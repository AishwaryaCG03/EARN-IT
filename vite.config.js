import tailwind from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const url = env.VITE_SUPABASE_URL,
    key = env.VITE_SUPABASE_ANON_KEY;
  if (url || key) {
    let valid = /^sb_publishable_[a-zA-Z0-9_-]+$/.test(key);
    try {
      valid ||=
        JSON.parse(Buffer.from(key.split(".")[1], "base64url")).role === "anon";
    } catch {}
    if (!valid || !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url))
      throw new Error(
        "Set a Supabase project URL and publishable or anon client key, or leave both blank.",
      );
  }
  return {
    plugins: [tailwind()],
    envPrefix: [],
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(url || ""),
      "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(key || ""),
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (url && id.includes("/node_modules/@supabase/"))
              return "supabase";
          },
        },
        onwarn(w, report) {
          if (
            w.code === "MODULE_LEVEL_DIRECTIVE" &&
            w.message.includes("use client")
          )
            return;
          report(w);
        },
      },
    },
  };
});
