/**
 * Iconos del menú "Agregar" y de los formularios (recordatorios, selector de
 * color). Viven aparte de `icons.tsx` para no mezclarse con los iconos de
 * navegación.
 */
import { Icon, type IconProps } from "@ui-kitten/components";

export const CheckIcon = (props: IconProps) => (
  <Icon {...props} name="checkmark" />
);

export const ChevronDownIcon = (props: IconProps) => (
  <Icon {...props} name="chevron-down" />
);

// Iconos del menú "Agregar" y de los selectores de recordatorio
export const BellIcon = (props: IconProps) => (
  <Icon {...props} name="bell-outline" />
);

export const TaskIcon = (props: IconProps) => (
  <Icon {...props} name="checkmark-square-2-outline" />
);

export const ExamIcon = (props: IconProps) => (
  <Icon {...props} name="file-text-outline" />
);

export const ClassIcon = (props: IconProps) => (
  <Icon {...props} name="book-open-outline" />
);

export const ClockIcon = (props: IconProps) => (
  <Icon {...props} name="clock-outline" />
);

export const RepeatIcon = (props: IconProps) => (
  <Icon {...props} name="repeat-outline" />
);

export const FlagIcon = (props: IconProps) => (
  <Icon {...props} name="flag" />
);
