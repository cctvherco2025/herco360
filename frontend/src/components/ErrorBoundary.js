import React from 'react';
import { Logo } from '@/components/Logo';
import Estrellas from '@/components/Estrellas';

const RELOAD_TS = 'app-error-reload-ts';
const RELOAD_COOLDOWN_MS = 15000;

// Un import() de chunk que falla (deploy nuevo, red intermitente, service worker
// viejo) tira un error con alguno de estos textos según el navegador.
function isChunkLoadError(error) {
  const msg = `${(error && (error.message || error.name)) || ''}`;
  return (
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /Loading CSS chunk/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /is not a valid JavaScript MIME type/i.test(msg) ||
    (error && error.name === 'ChunkLoadError')
  );
}

function recentlyReloaded() {
  try {
    const ts = Number(sessionStorage.getItem(RELOAD_TS) || 0);
    return ts && Date.now() - ts < RELOAD_COOLDOWN_MS;
  } catch (e) {
    return false;
  }
}

/**
 * Atrapa cualquier error de render de la app. Sin esto, un error en cualquier
 * componente desmontaba TODO el árbol de React y la pantalla quedaba en blanco
 * hasta refrescar a mano.
 *
 * - Error de carga de un chunk (típico tras un deploy) y no se recargó recién:
 *   recarga una vez para traer la versión nueva.
 * - Cualquier otro caso: muestra una tarjeta con "Recargar" y el detalle
 *   técnico del error (plegable) para poder diagnosticarlo.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null, copied: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('[ErrorBoundary]', error, info);
    this.setState({ info });
    if (isChunkLoadError(error) && !recentlyReloaded()) {
      try { sessionStorage.setItem(RELOAD_TS, String(Date.now())); } catch (e) { /* modo privado */ }
      window.location.reload();
    }
  }

  handleReload = () => {
    try { sessionStorage.removeItem(RELOAD_TS); } catch (e) { /* noop */ }
    window.location.reload();
  };

  detailText() {
    const { error, info } = this.state;
    const parts = [
      `Ruta: ${typeof window !== 'undefined' ? window.location.pathname : ''}`,
      `UA: ${typeof navigator !== 'undefined' ? navigator.userAgent : ''}`,
      `Error: ${(error && (error.stack || error.message)) || String(error)}`,
    ];
    if (info && info.componentStack) parts.push(`Component stack:${info.componentStack}`);
    return parts.join('\n');
  }

  handleCopy = () => {
    const text = this.detailText();
    const done = () => { this.setState({ copied: true }); setTimeout(() => this.setState({ copied: false }), 2000); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => {});
        return;
      }
    } catch (e) { /* noop */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta); done();
    } catch (e) { /* noop */ }
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    // Si es error de chunk y estamos por recargar, no muestres nada (evita el flash).
    if (isChunkLoadError(this.state.error) && !recentlyReloaded()) return null;

    // Mismo estilo que el login: cielo estrellado azul HERCO.
    return (
      <div className="relative isolate flex min-h-[100dvh] flex-col items-center justify-center gap-6 overflow-hidden bg-[radial-gradient(120%_90%_at_70%_0%,#2a4f7f_0%,#1e395e_45%,#122640_100%)] p-6 text-center">
        <Estrellas cantidad={90} brillantes={7} semilla={3} />
        <div className="relative"><Logo size="lg" /></div>
        <div className="relative max-w-md">
          <h1 className="font-heading text-[28px] font-bold leading-tight text-white">Algo no cargó bien</h1>
          <p className="mt-2 text-[15px] text-[#b5d4f4]">
            Puede ser una actualización reciente o una conexión inestable. Recarga la página para continuar.
          </p>
        </div>
        <div className="relative flex w-full max-w-xs flex-col gap-2.5 sm:max-w-none sm:w-auto sm:flex-row">
          <button
            onClick={this.handleReload}
            className="h-12 rounded-xl bg-white px-7 font-semibold text-[#1e395e] shadow-card hover:bg-[#eef5fb]"
            data-testid="error-boundary-reload"
          >
            Recargar
          </button>
          <button
            onClick={this.handleCopy}
            className="h-12 rounded-xl border border-white/30 px-5 text-sm font-medium text-white hover:bg-white/10"
          >
            {this.state.copied ? 'Copiado ✓' : 'Copiar detalle'}
          </button>
        </div>
        <details className="relative mt-1 w-full max-w-lg text-left">
          <summary className="cursor-pointer select-none text-center text-xs text-white/50">Ver detalle técnico</summary>
          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/15 bg-white/10 p-3 text-[11px] leading-relaxed text-white/80">
            {this.detailText()}
          </pre>
        </details>
      </div>
    );
  }
}
