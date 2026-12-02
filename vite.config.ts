import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { readSupabaseConfig } from './src/infrastructure/supabase/config';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_SUPABASE_');
  // Fail before bundling if a privileged key or partial configuration is supplied.
  if (Object.keys(env).length > 0) readSupabaseConfig(env);
  return {
    plugins: [react()],
    test: {
      include: ['src/**/*.test.{ts,tsx}'],
      environment: 'jsdom',
      setupFiles: ['./tests/unit/setup.ts'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['**/*.test.{ts,tsx}', '**/*.d.ts'],
        reporter: ['text', 'html', 'lcov'],
        thresholds: {
          'src/domain/**/*.{ts,tsx}': {
            statements: 80,
            branches: 80,
            functions: 80,
            lines: 80,
          },
        },
      },
    },
  };
});
