import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Top-level React ErrorBoundary preventing any uncaught UI/runtime error
 * from unmounting the app into a blank screen.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Неизвестная ошибка интерфейса.',
    };
  }

  override componentDidCatch(error: unknown): void {
    console.error('Korpus-4 UI error:', error);
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07090B] p-6 text-center text-[#E5E2DC]"
          style={{ backgroundColor: '#07090b', color: '#e5e2dc' }}
        >
          <div className="w-full max-w-md border border-[#E5E2DC]/20 bg-[#101418] p-6">
            <div className="font-mono-tabular text-xs tracking-widest text-[#D4A43E]">
              КОРПУС-4 · СБОЙ ОТОБРАЖЕНИЯ
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-wider text-[#F2EFE8]">
              ТРЕБУЕТСЯ ПЕРЕЗАГРУЗКА
            </h1>
            <p className="mt-2 text-sm text-[#A8A39A]">
              Произошёл сбой интерфейса. Нажмите кнопку ниже, чтобы восстановить экран игры.
            </p>
            {this.state.errorMessage && (
              <p className="mt-2 break-words font-mono-tabular text-[11px] text-[#7E7A72]">
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 w-full border border-[#D4A43E]/70 bg-[#991B1B] px-5 py-2.5 font-display text-sm font-semibold tracking-wider text-[#F7F4ED] transition-colors hover:bg-[#B91C1C] cursor-pointer"
            >
              ПЕРЕЗАГРУЗИТЬ ИГРУ
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
