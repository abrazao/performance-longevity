import type { NextConfig } from "next";

// Aplicação 100% autenticada com dados de saúde: todas as rotas são dinâmicas,
// por isso cacheComponents fica desligado (nada de dados do usuário em cache no servidor).
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  poweredByHeader: false,
  // Os roteiros .md são lidos em tempo de execução: inclua-os no pacote do servidor.
  outputFileTracingIncludes: { "/**": ["./src/ai/prompts/**/*.md"] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
