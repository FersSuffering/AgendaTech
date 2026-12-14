/**
 * ViewModel global de autenticación.
 *
 * Mantiene el estado de la sesión (usuario, carga inicial) y expone las
 * acciones de iniciar y cerrar sesión a todas las vistas mediante un contexto.
 * Delega las llamadas a la API en el servicio `authService` (Model).
 *
 * Offline First: el perfil del usuario se guarda en SQLite. Si al abrir la app
 * no hay conexión (o el servidor falla) pero existe un token guardado, se usa
 * ese perfil para entrar sin conexión. Solo se cierra la sesión cuando el
 * servidor confirma que el token ya no es válido.
 */
import React, { createContext, useContext, useEffect, useState } from "react";
import {
  borrarPerfilGuardado,
  guardarPerfil,
  obtenerPerfilGuardado,
} from "@/models/repositories/sesionRepository";
import * as authService from "@/models/services/authService";
import { esErrorDeConexion } from "@/models/services/errorApi";
import { cancelarNotificaciones } from "@/models/services/notificacionesService";
import type { PerfilUsuario } from "@/models/usuario";

/** Valor que el contexto de autenticación comparte con las vistas. */
interface AuthContextType {
  usuario: PerfilUsuario | null;
  nombreCompleto: string;
  cargando: boolean;
  correo: string;
  actualizarUsuario: (usuario: PerfilUsuario | null) => void;
  iniciarSesion: (correo: string, password: string) => Promise<void>;
  cerrarSesion: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Guarda el perfil en SQLite sin interrumpir el flujo si falla.
 * La copia local es un apoyo: no debe impedir iniciar sesión.
 *
 * @param perfil - Perfil devuelto por el servidor.
 */
const guardarPerfilSinInterrumpir = async (perfil: PerfilUsuario) => {
  try {
    await guardarPerfil(perfil);
  } catch (error) {
    console.warn("No se pudo guardar el perfil local:", error);
  }
};

/**
 * Proveedor del contexto de autenticación.
 * Al montarse verifica si existe una sesión activa consultando el perfil.
 *
 * @param props.children - Componentes que tendrán acceso al contexto.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<PerfilUsuario | null>(null);
  const [nombreCompleto, setNombreCompleto] = useState("");
  const [cargando, setCargando] = useState(true);
  const [correo, setCorreo] = useState("");

  /**
   * Actualiza el usuario y los datos derivados (nombre y correo).
   *
   * @param nuevoUsuario - Usuario autenticado, o `null` si no hay sesión.
   */
  const actualizarUsuario = (nuevoUsuario: PerfilUsuario | null) => {
    setUsuario(nuevoUsuario);
    setNombreCompleto(nuevoUsuario?.nombre || "");
    setCorreo(nuevoUsuario?.correo || "");
  };

  // Verifica la sesión al iniciar la aplicación.
  useEffect(() => {
    let activo = true;

    const verificarSesion = async () => {
      try {
        const perfil = await authService.obtenerPerfil();

        await guardarPerfilSinInterrumpir(perfil);

        if (activo) {
          actualizarUsuario(perfil);
        }
      } catch (error) {
        let perfilLocal: PerfilUsuario | null = null;

        // Sin conexión o servidor caído: se usa el perfil guardado, si hay token.
        if (esErrorDeConexion(error) && (await authService.obtenerToken())) {
          try {
            perfilLocal = await obtenerPerfilGuardado();
          } catch (errorLocal) {
            console.warn("No se pudo leer el perfil local:", errorLocal);
          }
        }

        if (activo) {
          actualizarUsuario(perfilLocal);
        }
      } finally {
        if (activo) {
          setCargando(false);
        }
      }
    };

    verificarSesion();

    return () => {
      activo = false;
    };
  }, []);

  /**
   * Inicia sesión y carga el perfil del usuario en el contexto.
   * Requiere conexión (el servidor valida las credenciales).
   *
   * @param correo - Correo electrónico del usuario.
   * @param password - Contraseña del usuario.
   * @throws {Error} Si las credenciales son incorrectas.
   */
  const iniciarSesion = async (correo: string, password: string) => {
    await authService.iniciarSesion(correo, password);

    const perfil = await authService.obtenerPerfil();

    await guardarPerfilSinInterrumpir(perfil);

    actualizarUsuario(perfil);
  };

  /**
   * Cierra la sesión y limpia el usuario del contexto.
   * Las agendas y los cambios pendientes del usuario se conservan en el
   * dispositivo y se sincronizan cuando vuelva a iniciar sesión.
   */
  const cerrarSesion = async () => {
    await authService.cerrarSesion();

    // Los avisos de este usuario no deben sonar mientras no haya sesión ni para otro usuario.
    await cancelarNotificaciones();

    try {
      await borrarPerfilGuardado();
    } catch (error) {
      console.warn("No se pudo borrar el perfil local:", error);
    }

    actualizarUsuario(null);
  };

  return (
    <AuthContext.Provider
      value={{
        usuario,
        nombreCompleto,
        cargando,
        correo,
        actualizarUsuario,
        iniciarSesion,
        cerrarSesion,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook para consumir el contexto de autenticación.
 *
 * @returns Estado y acciones de la sesión.
 * @throws {Error} Si se usa fuera de `AuthProvider`.
 */
export function useAuth() {
  const context = useContext(AuthContext);

  if (context === undefined) {
    throw new Error("useAuth debe utilizarse dentro de AuthProvider");
  }

  return context;
}
