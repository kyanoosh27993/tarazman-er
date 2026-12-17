/* موج ۲ (DEC-14) — چارچوب تست واحد vitest: منطق مالی خالص (rules/jalali/format/dataStamp) در محیط node */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    reporters: 'default',
    // منطق مالی async (WebCrypto) — timeout سخاوتمندانه برای CI کند
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
