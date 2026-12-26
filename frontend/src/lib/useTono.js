import { useTheme } from '@/context/ThemeContext';
import { colorTexto } from '@/lib/constants';

// tono(color): el mismo color con contraste suficiente para etiquetas pequeñas
// sobre su propio fondo suave, según el tema claro u oscuro.
export default function useTono() {
  const { isDark } = useTheme();
  return (c) => colorTexto(c, isDark);
}
