import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { MissingEnvError, supabaseConfig } from "@/lib/supabase/config";

const PUBLIC_PATHS = ["/login", "/auth", "/privacidade", "/termos"];

/** Renova a sessão do Supabase e redireciona visitantes sem login. A autorização real fica na RLS e no DAL. */
function configErrorPage(e: MissingEnvError) {
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Configuração incompleta</title>
<body style="font-family:system-ui;background:#101713;color:#f0f5f1;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6">
<h1 style="color:#a8ed81">Configuração incompleta</h1>
<p>Falta(m) no <code>.env.local</code>: <strong>${e.missing.join(", ")}</strong></p>
<ol>
<li>Abra o Docker Desktop e rode <code>npx supabase start</code> na pasta do projeto.</li>
<li>Rode <code>npx supabase status</code> e copie <em>API URL</em> para <code>NEXT_PUBLIC_SUPABASE_URL</code>, <em>Publishable key</em> para <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> e <em>Secret key</em> para <code>SUPABASE_SECRET_KEY</code>.</li>
<li>Salve o <code>.env.local</code> na mesma pasta do <code>package.json</code> (no Windows, confira se não virou <code>.env.local.txt</code>).</li>
<li>Pare e rode de novo <code>npm run dev</code>. Para conferir: <code>npm run check-env</code>.</li>
</ol></body></html>`;
  return new NextResponse(html, { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

export async function proxy(request: NextRequest) {
  let config;
  try {
    config = supabaseConfig();
  } catch (e) {
    if (e instanceof MissingEnvError) return configErrorPage(e);
    throw e;
  }
  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  let claims = null;
  try {
    const { data } = await supabase.auth.getClaims();
    claims = data?.claims ?? null;
  } catch {
    // Supabase fora do ar: trata como visitante sem sessão em vez de derrubar a página.
  }
  const path = request.nextUrl.pathname;
  const isPublic = path === "/" || PUBLIC_PATHS.some((p) => path.startsWith(p));
  if (!claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
