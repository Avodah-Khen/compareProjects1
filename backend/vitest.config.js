import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // dotenv never replaces a variable that is already set, so these keep a
    // developer's own backend/.env photo storage out of the tests. Tests that
    // need storage switch it on themselves.
    env: { ENABLE_MEDIA_UPLOAD: '', MEDIA_STORAGE: '' },
  },
});
