// Local runner of the UI implementer (not committed): the same tests on a server of its own build
// at port 4174, so that parallel agents do not share a stale server.
import base from './playwright.config';

const PORT = 4174;

export default {
  ...base,
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite build --mode test --outDir dist-ui --emptyOutDir && npx vite preview --mode test --outDir dist-ui --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/tests/cases/harness.html`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
};
