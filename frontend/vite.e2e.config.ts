import { fileURLToPath, URL } from "node:url";
import { mergeConfig } from "vite";
import base from "./vite.config.ts";

/** The production app with Clerk's browser SDK swapped for a test stub. */
export default mergeConfig(base, {
  resolve: {
    alias: { "@clerk/react": fileURLToPath(new URL("./e2e/clerk-stub.tsx", import.meta.url)) },
  },
  define: {
    "import.meta.env.VITE_CLERK_PUBLISHABLE_KEY": JSON.stringify("pk_test_e2e"),
    "import.meta.env.VITE_API_URL": JSON.stringify("http://localhost:5101"),
    "import.meta.env.VITE_SOCKET_URL": JSON.stringify(""),
  },
  build: { outDir: "dist-e2e" },
  server: { port: 5183, strictPort: true },
  preview: { port: 5183, strictPort: true },
});
