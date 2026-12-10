import { LoginForm } from "./login-form";

export const metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <h1 className="h1">Performance & Longevity 50+</h1>
      {sp.excluida && <p role="status" className="card">Sua conta e seus dados foram excluídos.</p>}
      <LoginForm />
    </main>
  );
}
