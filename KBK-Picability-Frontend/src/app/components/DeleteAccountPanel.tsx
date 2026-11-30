import { useState } from 'react';
import { Trash2, ChevronRight, AlertTriangle } from 'lucide-react';

type Props = { token: string; onDeleted: () => void; isDark?: boolean };
const API = 'https://kbk-picability-backend.onrender.com';

export function DeleteAccountPanel({ token, onDeleted, isDark = true }: Props) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function removeAccount() {
    if (confirmation !== 'DELETE') return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API}/api/account/me`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ password })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || 'Account deletion failed.');
      onDeleted();
    } catch (e) { setError(e instanceof Error ? e.message : 'Account deletion failed.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="w-full">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`w-full flex items-center gap-3 rounded-2xl px-4 py-4 text-left ${
            isDark
              ? 'bg-slate-800 hover:bg-slate-700 text-rose-400'
              : 'bg-slate-50 hover:bg-rose-50 text-rose-600'
          }`}
        >
          <Trash2 className="w-5 h-5 shrink-0" />
          <span className="flex-1 text-sm font-semibold">
            Delete account
          </span>
          <ChevronRight className="w-4 h-4" />
        </button>
      ) : (
        <div className={`rounded-2xl border p-4 space-y-4 ${
          isDark
            ? 'bg-slate-800 border-rose-500/30'
            : 'bg-rose-50 border-rose-200'
        }`}>
          <div className="flex items-center gap-2 text-rose-500">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h3 className="font-bold">
              Permanently delete account?
            </h3>
          </div>

          <p className={`text-sm leading-relaxed ${
            isDark ? 'text-slate-300' : 'text-slate-600'
          }`}>
            Your profile, friendships, check-ins, photos and shared
            two-person streaks will be deleted. This cannot be undone.
          </p>

          <div>
            <label
              htmlFor="delete-password"
              className="block text-sm font-semibold mb-2"
            >
              Current password
            </label>
            <input
              id="delete-password"
              type="password"
              autoComplete="current-password"
              value={password}
              disabled={busy}
              onChange={e => setPassword(e.target.value)}
              className={`w-full min-w-0 rounded-xl border px-3 py-3 text-base ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <div>
            <label
              htmlFor="delete-confirm"
              className="block text-sm font-semibold mb-2"
            >
              Type DELETE to confirm
            </label>
            <input
              id="delete-confirm"
              value={confirmation}
              disabled={busy}
              autoComplete="off"
              onChange={e => setConfirmation(e.target.value)}
              className={`w-full min-w-0 rounded-xl border px-3 py-3 text-base ${
                isDark
                  ? 'bg-slate-900 border-slate-700 text-white'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-rose-500">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy || !password || confirmation !== 'DELETE'}
            onClick={removeAccount}
            className="w-full rounded-xl bg-rose-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"
          >
            {busy ? 'Deleting account...' : 'Permanently delete'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setOpen(false);
              setError('');
              setPassword('');
              setConfirmation('');
            }}
            className={`w-full rounded-xl px-4 py-3 text-sm font-semibold ${
              isDark ? 'bg-slate-700' : 'bg-white'
            }`}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
