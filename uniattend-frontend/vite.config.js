import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const { VITE_API_PROXY_TARGET, VITE_DEV_PORT } = loadEnv(
    mode,
    process.cwd(),
  );
  const proxy = {
    "/api": process.env.VITE_API_PROXY_TARGET || VITE_API_PROXY_TARGET ||
      `http://127.0.0.1:${process.env.PORT || 8001}`,
  };
  const port = Number(process.env.VITE_DEV_PORT || VITE_DEV_PORT || 5174);

  return {
    plugins: [react()],
    server: { port, strictPort: true, proxy },
    preview: { port, strictPort: true, proxy },
  };
});
