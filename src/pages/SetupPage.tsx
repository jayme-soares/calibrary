import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useTestConnection } from '../hooks/useCalibreAPI';

export function SetupPage() {
  const navigate = useNavigate();
  const { serverUrl: savedUrl, username: savedUsername, setConnection, isConfigured } =
    useAuthStore();
  const testConnection = useTestConnection();

  const [serverUrl, setServerUrl] = useState(savedUrl || 'https://example.com/calibre-web');
  const [username, setUsername] = useState(savedUsername);
  const [password, setPassword] = useState('');
  const [testResult, setTestResult] = useState<'idle' | 'success' | 'failure'>('idle');

  const isMock = import.meta.env.VITE_USE_MOCK_API === 'true';

  async function handleTest(e: FormEvent) {
    e.preventDefault();
    setTestResult('idle');
    const ok = await testConnection.mutateAsync({ serverUrl, username, password });
    setTestResult(ok ? 'success' : 'failure');
  }

  function handleSaveAndContinue() {
    setConnection({ serverUrl, username, password });
    navigate('/library');
  }

  return (
    <div className="mx-auto max-w-md p-4 md:p-8">
      <h1 className="mb-1 text-2xl font-semibold">Connect to Calibre Web</h1>
      <p className="mb-6 text-sm text-[var(--reader-muted)]">
        Enter your self-hosted Calibre Web server details.
        {isMock && (
          <span className="mt-1 block rounded-md bg-amber-100 p-2 text-amber-900">
            Mock API mode is ON — any URL/credentials will work; the app talks to
            local fixture data, not a real server.
          </span>
        )}
      </p>

      <form onSubmit={handleTest} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Server URL
          <input
            type="url"
            required
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            placeholder="https://your-server.example.com"
            className="touch-target rounded-md border border-[var(--reader-border)] bg-transparent px-3 py-2"
          />
          <span className="text-xs text-[var(--reader-muted)]">
            Just the base address — no need to include <code>/opds</code>, the app adds
            that itself.
          </span>
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium">
          Username
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="touch-target rounded-md border border-[var(--reader-border)] bg-transparent px-3 py-2"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm font-medium">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="touch-target rounded-md border border-[var(--reader-border)] bg-transparent px-3 py-2"
          />
          <span className="text-xs text-[var(--reader-muted)]">
            Stored locally, lightly obfuscated — not real encryption. Avoid reusing a
            password from elsewhere.
          </span>
        </label>

        <button
          type="submit"
          disabled={testConnection.isPending}
          className="touch-target rounded-md border border-[var(--reader-border)] px-4 py-2 font-medium hover:bg-[var(--reader-border)]/40 disabled:opacity-50"
        >
          {testConnection.isPending ? 'Testing…' : 'Test Connection'}
        </button>

        {testResult === 'success' && (
          <p className="text-sm text-green-700" role="status">
            ✓ Connection successful.
          </p>
        )}
        {testResult === 'failure' && (
          <p className="text-sm text-red-700" role="alert">
            ✗ Could not connect. Check the URL and credentials.
          </p>
        )}

        <button
          type="button"
          onClick={handleSaveAndContinue}
          disabled={testResult !== 'success' && !isMock}
          className="touch-target rounded-md bg-[var(--reader-text)] px-4 py-2 font-medium text-[var(--reader-bg)] disabled:opacity-50"
        >
          Save &amp; Continue
        </button>
        {isConfigured && (
          <p className="text-center text-xs text-[var(--reader-muted)]">
            A connection is already saved — saving again will replace it.
          </p>
        )}
      </form>
    </div>
  );
}
