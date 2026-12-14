/**
 * Vista de configuración (pestaña "Ajustes").
 * Solo contiene la interfaz; el estado y las acciones están en `useConfiguracionViewModel`.
 */
import { Avatar, Menu, MenuItem, Text } from "@ui-kitten/components";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BotonPrimario from "@/components/botonPrimario";
import {
  AgendasIcon,
  AsignaturasIcon,
  NotificacionesIcon,
  SemestresIcon,
} from "@/components/icons";
import Tarjeta from "@/components/tarjeta";
import { Color } from "@/constants/theme";
import { useConfiguracionViewModel } from "@/viewModels/tabs/useConfiguracionViewModel";

export default function ConfiguracionView() {
  const {
    nombreCompleto,
    correo,
    cargando,
    indiceTerminos,
    indicePersonalizacion,
    seleccionar,
    irAAgendas,
    irASemestres,
    irAAsignaturas,
    irANotificaciones,
    manejarCierreSesion,
  } = useConfiguracionViewModel();

  return (
    <SafeAreaView style={styles.contenedor} edges={["top"]}>
      <View style={styles.contenido}>
        <Tarjeta>
          <View style={styles.perfil}>
            <Avatar
              name={nombreCompleto}
              status="primary"
              shape="round"
              size="giant"
            />

            <Text category="h5" style={styles.nombre}>
              {nombreCompleto}
            </Text>
          </View>

          <Text category="s1" style={styles.correo}>
            {correo}
          </Text>

          {/* CERRAR SESIÓN */}
          <View style={styles.contenedorCerrarSesion}>
            <BotonPrimario onPress={manejarCierreSesion} disabled={cargando}>
              {cargando ? "Cerrando Sesión..." : "Cerrar Sesión"}
            </BotonPrimario>
          </View>
        </Tarjeta>

        <Tarjeta>
          <Text category="h5" style={styles.tituloGeneral}>
            Términos Escolares
          </Text>

          <Menu
            scrollEnabled={false}
            bounces={false}
            selectedIndex={indiceTerminos}
            onSelect={(indice) => seleccionar(0, indice)}
          >
            {/* OPCIÓN AGENDAS */}
            <MenuItem
              title={() => <Text category="h6">Agendas</Text>}
              accessoryLeft={(props) => (
                <AgendasIcon
                  {...props}
                  selected={indiceTerminos?.row === 0}
                />
              )}
              onPress={irAAgendas}
              style={styles.opcionMenu}
            />

            {/* OPCIÓN SEMESTRES */}
            <MenuItem
              title={() => <Text category="h6">Semestres</Text>}
              accessoryLeft={(props) => (
                <SemestresIcon
                  {...props}
                  selected={indiceTerminos?.row === 1}
                />
              )}
              onPress={irASemestres}
              style={styles.opcionMenu}
            />

            {/* OPCIÓN ASIGNATURAS */}
            <MenuItem
              title={() => <Text category="h6">Asignaturas</Text>}
              accessoryLeft={(props) => (
                <AsignaturasIcon
                  {...props}
                  selected={indiceTerminos?.row === 2}
                />
              )}
              onPress={irAAsignaturas}
              style={styles.opcionMenu}
            />
          </Menu>

          <Text category="h5" style={styles.tituloGeneral}>
            Personalización
          </Text>
          <Menu
            scrollEnabled={false}
            bounces={false}
            selectedIndex={indicePersonalizacion}
            onSelect={(indice) => seleccionar(1, indice)}
          >
            {/* OPCIÓN NOTIFICACIONES */}
            <MenuItem
              title={() => <Text category="h6">Notificaciones</Text>}
              accessoryLeft={(props) => (
                <NotificacionesIcon
                  {...props}
                  selected={indicePersonalizacion?.row === 0}
                />
              )}
              onPress={irANotificaciones}
              style={styles.opcionMenu}
            />
          </Menu>
        </Tarjeta>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: Color.background,
  },

  contenido: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 20,
    justifyContent: "space-between",
  },

  perfil: {
    flexDirection: "row",
    alignItems: "center",
  },

  nombre: {
    flex: 1,
    flexShrink: 1,
    marginLeft: 16,
  },

  correo: {
    marginTop: 10,
    alignItems: "center",
  },

  contenedorCerrarSesion: {
    marginTop: 10,
  },

  tituloGeneral: {
    paddingBottom: 10,
    marginTop: 10,
  },

  opcionMenu: {
    paddingVertical: 15,
  },
});
