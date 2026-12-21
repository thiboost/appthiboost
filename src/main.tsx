import {Component, StrictMode, type ErrorInfo, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import {
  bootstrapAppVersionReset,
  getActiveBuildId,
  resetAllBrowserData,
  startAppVersionWatcher,
} from './lib/appVersionReset';

// Recover once automatically if a stale cached HTML references a missing hashed JS/CSS chunk
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    try {
      const key = 'thiboost_preload_reloaded';
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        void resetAllBrowserData(getActiveBuildId(), {
          clearServerSession: true,
          unregisterSw: true,
        }).finally(() => {
          window.location.reload();
        });
      }
    } catch {
      window.location.reload();
    }
  });
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<{children: ReactNode}, ErrorBoundaryState> {
  state: ErrorBoundaryState = {hasError: false, errorMessage: ''};

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erreur inattendue lors de l’affichage.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ThiBoost UI ErrorBoundary]:', error, info.componentStack);
  }

  private handleReload = () => {
    try {
      sessionStorage.removeItem('thiboost_preload_reloaded');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  private handleClearCacheAndReload = async () => {
    try {
      await resetAllBrowserData(getActiveBuildId(), {
        clearServerSession: true,
        unregisterSw: true,
      });
    } catch {
      // ignore cleanup failures
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-6 font-sans">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-7 text-center shadow-2xl space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-2xl font-black text-indigo-300">
              !
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-black text-white">
                Impossible d’afficher la page
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Un problème temporaire ou un cache obsolète a empêché le chargement de l’application.
              </p>
              {this.state.errorMessage && (
                <p className="text-xs text-slate-400 bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm transition cursor-pointer"
              >
                Recharger la page
              </button>
              <button
                type="button"
                onClick={this.handleClearCacheAndReload}
                className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition cursor-pointer"
              >
                Vider le cache &amp; recharger
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// Polyfill Node.prototype.removeChild and insertBefore to protect React
// from crashing when Google Translate wraps or mutates DOM text nodes into <font> elements
if (typeof Node === 'function' && Node.prototype) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) {
      if (console && typeof console.warn === 'function') {
        console.warn('Google Translate DOM safety: prevented removeChild crash on unparented node', child);
      }
      return child;
    }
    return originalRemoveChild.apply(this, [child]) as T;
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      if (console && typeof console.warn === 'function') {
        console.warn('Google Translate DOM safety: prevented insertBefore crash on unparented reference node', referenceNode);
      }
      return newNode;
    }
    return originalInsertBefore.apply(this, [newNode, referenceNode]) as T;
  };
}

async function bootstrap() {
  // Wipe all stale browser storage/caches/cookies/IndexedDB BEFORE App & Firebase initialize
  try {
    await bootstrapAppVersionReset();
  } catch {
    // non-blocking so app always boots
  }

  const { default: App } = await import('./App.tsx');

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>,
  );

  // Watch for subsequent app updates while open or when returning to the tab
  startAppVersionWatcher();
}

void bootstrap();

