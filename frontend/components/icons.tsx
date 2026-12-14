/**
 * Iconos de la aplicación (todos en este archivo).
 *
 * Cada icono es un componente que envuelve `Icon` de UI Kitten (Eva Icons).
 * Los que aceptan `selected` cambian entre la variante rellena y la de contorno.
 * Están agrupados según dónde se usan; si un icono se usa en varios lugares,
 * vive en el grupo de su uso principal.
 */
import { Icon, type IconProps } from "@ui-kitten/components";
import { Color } from "@/constants/theme";

/** Props de los iconos que pueden mostrarse seleccionados. */
type CustomIconProps = IconProps & {
  selected?: boolean;
};

/** Icono de menú de Configuración: color primario y tamaño fijo, sin importar el estilo recibido. */
const estiloMenu = (style: IconProps["style"]) => [style, { width: 30, height: 30 }];

/* -------------------------------------------------------------------------- */
/* Marca y sesión (login, registro, recuperar y restablecer contraseña)        */
/* -------------------------------------------------------------------------- */

export const LogoIcon = (props: IconProps) => (
  <Icon {...props} name="bookmark" />
);

export const MailIcon = (props: IconProps) => (
  <Icon {...props} name="email-outline" />
);

export const LockIcon = (props: IconProps) => (
  <Icon {...props} name="lock-outline" />
);

export const PersonIcon = (props: IconProps) => (
  <Icon {...props} name="person-outline" />
);

/** Ojo del campo de contraseña: `selected` = la contraseña se ve. */
export const EyeIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon {...props} name={selected ? "eye" : "eye-off"} />
);

/* -------------------------------------------------------------------------- */
/* Barra de pestañas                                                           */
/* -------------------------------------------------------------------------- */

export const HomeIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon {...props} name={selected ? "home" : "home-outline"} />
);

export const PlannerIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon {...props} name={selected ? "bookmark" : "bookmark-outline"} />
);

/** También se usa en el selector de fecha (`CampoFecha`). */
export const CalendarIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon {...props} name={selected ? "calendar" : "calendar-outline"} />
);

export const SettingsIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon {...props} name={selected ? "settings" : "settings-outline"} />
);

/* -------------------------------------------------------------------------- */
/* Menú "Agregar" y tipo de elemento (también en las tarjetas de la agenda)    */
/* -------------------------------------------------------------------------- */

export const BellIcon = (props: IconProps) => (
  <Icon {...props} name="bell-outline" />
);

export const TaskIcon = (props: IconProps) => (
  <Icon {...props} name="attach-2-outline" />
);

export const ExamIcon = (props: IconProps) => (
  <Icon {...props} name="file-text-outline" />
);

export const ClassIcon = (props: IconProps) => (
  <Icon {...props} name="book-open-outline" />
);

/* -------------------------------------------------------------------------- */
/* Menú de Configuración (Agendas, Semestres y Asignaturas)                    */
/* -------------------------------------------------------------------------- */

export const AgendasIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon
    {...props}
    name={selected ? "book" : "book-outline"}
    fill={Color.primary}
    style={estiloMenu(props.style)}
  />
);

export const SemestresIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon
    {...props}
    name={selected ? "calendar" : "calendar-outline"}
    fill={Color.primary}
    style={estiloMenu(props.style)}
  />
);

export const AsignaturasIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon
    {...props}
    name={selected ? "bookmark" : "bookmark-outline"}
    fill={Color.primary}
    style={estiloMenu(props.style)}
  />
);

export const NotificacionesIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon
    {...props}
    name={selected ? "bell" : "bell-outline"}
    fill={Color.primary}
    style={estiloMenu(props.style)}
  />
);

/* -------------------------------------------------------------------------- */
/* Encabezados, botones y acciones (regresar, crear, guardar, editar, etc.)    */
/* -------------------------------------------------------------------------- */

export const BackIcon = (props: IconProps) => (
  <Icon {...props} name="arrow-back" />
);

export const PlusIcon = (props: IconProps) => (
  <Icon {...props} name="plus-outline" />
);

export const SaveIcon = (props: IconProps) => (
  <Icon {...props} name="save-outline" />
);

export const EditIcon = (props: IconProps) => (
  <Icon {...props} name="edit-outline" />
);

export const DeleteIcon = (props: IconProps) => (
  <Icon {...props} name="trash-2-outline" />
);

/** Acción de deslizar en la tarjeta de agenda: archivar. */
export const ArchiveIcon = (props: IconProps) => (
  <Icon {...props} name="archive-outline" />
);

/** Acción de deslizar en la tarjeta de agenda: desarchivar. */
export const UnarchiveIcon = (props: IconProps) => (
  <Icon {...props} name="undo-outline" />
);

/* -------------------------------------------------------------------------- */
/* Selección y estado                                                          */
/* -------------------------------------------------------------------------- */

/** Estado de una agenda o semestre (activo / inactivo). */
export const AgendaStatusIcon = ({ selected, ...props }: CustomIconProps) => (
  <Icon
    {...props}
    name={selected ? "checkmark-circle-2" : "checkmark-circle-2-outline"}
  />
);

/** Palomita de la opción elegida en menús, listas y paletas. */
export const CheckIcon = (props: IconProps) => (
  <Icon {...props} name="checkmark" />
);

/** Flecha de los selectores desplegables. */
export const ChevronDownIcon = (props: IconProps) => (
  <Icon {...props} name="chevron-down" />
);

/* -------------------------------------------------------------------------- */
/* Datos de formularios y tarjetas (hora, repetición y prioridad)              */
/* -------------------------------------------------------------------------- */

export const ClockIcon = (props: IconProps) => (
  <Icon {...props} name="clock-outline" />
);

export const RepeatIcon = (props: IconProps) => (
  <Icon {...props} name="repeat-outline" />
);

export const FlagIcon = (props: IconProps) => (
  <Icon {...props} name="flag" />
);
