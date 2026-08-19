import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { httpCalibreClient, type ConnectionConfig } from '../services/calibre';
import { obfuscate, deobfuscate } from '../services/storage/secureConfigStorage';

interface AuthState {
  serverUrl: string;
  username: string;
  /** Obfuscated at rest; see secureConfigStorage for caveats. */
  passwordObfuscated: string;
  isConfigured: boolean;
  connectionVerified: boolean;

  setConnection: (config: ConnectionConfig) => void;
  clearConnection: () => void;
  getPlainConfig: () => ConnectionConfig | null;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      serverUrl: '',
      username: '',
      passwordObfuscated: '',
      isConfigured: false,
      connectionVerified: false,

      setConnection: (config) => {
        set({
          serverUrl: config.serverUrl,
          username: config.username,
          passwordObfuscated: obfuscate(config.password),
          isConfigured: true,
          connectionVerified: true,
        });
        httpCalibreClient.configure(config);
      },

      clearConnection: () => {
        set({
          serverUrl: '',
          username: '',
          passwordObfuscated: '',
          isConfigured: false,
          connectionVerified: false,
        });
      },

      getPlainConfig: () => {
        const { serverUrl, username, passwordObfuscated } = get();
        if (!serverUrl) return null;
        return { serverUrl, username, password: deobfuscate(passwordObfuscated) };
      },
    }),
    {
      name: 'calibre-reader-auth',
      storage: createJSONStorage(() => localStorage),
      // Rehydrate the axios client with the persisted config on app boot.
      onRehydrateStorage: () => (state) => {
        if (state?.isConfigured) {
          const config = state.getPlainConfig();
          if (config) httpCalibreClient.configure(config);
        }
      },
    }
  )
);
