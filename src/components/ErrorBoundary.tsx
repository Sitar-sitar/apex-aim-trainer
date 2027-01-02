import React from 'react';
import { AlertTriangle, Home, RotateCcw, Trash2 } from 'lucide-react';
import { clearAllLocalStorage } from '../lib/storage';

interface Props {
  children: React.ReactNode;
  scope?: 'app' | 'arena';
  onReturnToLobby?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message:
        error?.message || '予期しないエラーが発生しました。',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(
      `[ErrorBoundary:${this.props.scope ?? 'app'}]`,
      error,
      info.componentStack
    );
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  private handleResetAndReload = () => {
    clearAllLocalStorage();
    window.location.reload();
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isArena = this.props.scope === 'arena';

    return (
      <div className="min-h-screen w-full bg-[#0b0e14] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-lg rounded-2xl border border-rose-500/40 bg-[#101622] p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-white">
                {isArena
                  ? '3D トレーニング画面でエラーが発生しました'
                  : 'アプリケーションエラーが発生しました'}
              </h1>
              <p className="text-xs text-slate-400">
                {isArena
                  ? 'WebGL レンダリングまたはセッション実行中に問題が発生しました。'
                  : '画面の再読み込みまたは設定リセットで復旧できます。'}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3 font-mono-num text-xs text-rose-200 break-words">
            {this.state.message}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            {isArena && this.props.onReturnToLobby && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onReturnToLobby?.();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                ロビーへ戻る
              </button>
            )}
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#00f5d4]/40 bg-[#00f5d4]/15 px-4 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/25 transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              再試行
            </button>
            {!isArena && (
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-4 py-2 text-xs font-bold text-white hover:bg-rose-400 transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                ローカル設定を初期化して再読み込み
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
