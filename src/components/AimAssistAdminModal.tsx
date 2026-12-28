import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldAlert, X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  isAimAssistVisible: boolean;
  onConfirmVisibility: (nextVisible: boolean) => void;
  onClose: () => void;
}

export const AimAssistAdminModal: React.FC<Props> = ({
  isOpen,
  isAimAssistVisible,
  onConfirmVisibility,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPassword('');
    setErrorMsg(null);
    setSubmitting(false);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  if (!isOpen) return null;

  const nextVisible = !isAimAssistVisible;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    if (!trimmed) {
      setErrorMsg('パスワードを入力してください。');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/aim-assist/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (res.ok && data.ok) {
        onConfirmVisibility(nextVisible);
        setPassword('');
        onClose();
        return;
      }
      setErrorMsg(data.error || 'パスワードが正しくありません。');
    } catch {
      setErrorMsg('認証サーバーに接続できませんでした。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/78 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aa-admin-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#101622] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-[#00f5d4]">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="aa-admin-modal-title"
                className="font-display text-base font-bold tracking-wide text-white"
              >
                エイムアシスト表示管理
              </h2>
              <p className="text-[11px] text-slate-400">
                管理者パスワードによる表示／非表示切替
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition cursor-pointer"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5">
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-2.5 text-xs">
            <span className="text-slate-400">現在のステータス</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isAimAssistVisible
                  ? 'border border-[#00f5d4]/40 bg-[#00f5d4]/15 text-[#00f5d4]'
                  : 'border border-slate-600 bg-slate-800 text-slate-300'
              }`}
            >
              {isAimAssistVisible ? (
                <>
                  <Eye className="h-3 w-3" />
                  表示中
                </>
              ) : (
                <>
                  <EyeOff className="h-3 w-3" />
                  非表示（自動OFF）
                </>
              )}
            </span>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-400/25 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90 leading-relaxed">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
            <span>
              {isAimAssistVisible
                ? '非表示にするとロビー・一時停止画面・設定・HUDからエイムアシスト欄が隠れ、機能自体も自動でOFFになります。'
                : '認証に成功するとエイムアシスト欄が再表示され、ON/OFF・強度を再び操作できます。'}
            </span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="aa-admin-password"
              className="block text-xs font-medium text-slate-300"
            >
              管理パスワード
            </label>
            <input
              ref={inputRef}
              id="aa-admin-password"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="パスワードを入力"
              className="w-full rounded-lg border border-slate-700 bg-[#0b0f18] px-3.5 py-2.5 font-mono-num text-sm tracking-widest text-white placeholder:text-slate-500 focus:border-[#00f5d4] focus:outline-none"
            />
            {errorMsg && (
              <p className="text-[11px] font-medium text-rose-400" role="alert">
                {errorMsg}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition cursor-pointer"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-wider transition cursor-pointer disabled:opacity-50 ${
                nextVisible
                  ? 'bg-[#00f5d4] text-[#071316] hover:bg-[#3dfce2]'
                  : 'bg-rose-500 text-white hover:bg-rose-400'
              }`}
            >
              {nextVisible ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  {submitting ? '認証中...' : '認証して表示に戻す'}
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  {submitting ? '認証中...' : '認証して非表示にする'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
