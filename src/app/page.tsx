import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 px-6">
      <p className="text-sm font-semibold uppercase tracking-widest text-primary">Performance & Longevity 50+</p>
      <h1 className="text-4xl font-bold leading-tight">Força, músculo e autonomia, com segurança em primeiro lugar.</h1>
      <p className="text-muted">
        Anamnese completa, triagem de segurança, programa de treino individualizado, registro de cada série e cardápio educacional. O coach de IA roda com
        modelo aberto local: seus dados de saúde não são enviados a provedores no exterior.
      </p>
      <div className="flex gap-3">
        <Link href="/login" className="btn-primary">Entrar ou criar conta</Link>
        <Link href="/privacidade" className="btn-ghost">Privacidade</Link>
      </div>
      <p className="text-xs text-muted">Conteúdo educacional. Não substitui avaliação médica, nutricional ou de profissional de educação física.</p>
    </main>
  );
}
