import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import {
  clearChunkReloadGuard,
  isDynamicImportError,
  tryReloadOnceForChunkError,
} from '../utils/lazyWithRetry.ts';

interface AppErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    hasError: false,
    isChunkError: false,
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      isChunkError: isDynamicImportError(error),
    };
  }

  componentDidCatch(error: Error): void {
    if (isDynamicImportError(error)) {
      tryReloadOnceForChunkError();
    }
  }

  private handleReload = (): void => {
    if (typeof window === 'undefined') return;
    clearChunkReloadGuard();
    window.location.reload();
  };

  private handleResetHome = (): void => {
    if (typeof window === 'undefined') return;
    clearChunkReloadGuard();
    window.location.assign('/');
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7F5] dark:bg-[#080C15] px-5 py-10">
        <div className="w-full max-w-md rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center shadow-lg space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {this.state.isChunkError
                ? 'Grow-Life Updated in Background'
                : 'Something Interrupted This Screen'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {this.state.isChunkError
                ? 'A newer version of the app is ready. Reload once to keep everything running smoothly.'
                : 'Your health records and bookings are safe. Tap reload to continue where you left off.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-3 text-sm font-semibold text-white min-h-[44px]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reload App
            </button>
            <button
              type="button"
              onClick={this.handleResetHome}
              className="flex-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 min-h-[44px]"
            >
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
