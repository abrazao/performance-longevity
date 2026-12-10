import Link from "next/link";
import { requireUser, CONSENT_TERM_VERSION } from "@/lib/dal";
import { grantConsents } from "@/features/consent/actions";

export const metadata = { title: "Consentimento" };

export default async function ConsentPage({ searchParams }: PageProps<"/consentimento">) {
  await requireUser();
  const sp = await searchParams;
  return (
    <main className="mx-auto max-w-xl px-6 py-10">
      <h1 className="h1">Seus dados de saúde</h1>
      <p className="mt-2 text-muted">
        Para funcionar, o app trata dados pessoais sensíveis (saúde, medicamentos, medidas). Pela LGPD, pedimos seu consentimento específico para cada
        finalidade. Você pode revogar a qualquer momento em Conta. Termo {CONSENT_TERM_VERSION}.
      </p>
      {sp.erro === "saude" && <p role="alert" className="mt-4 text-danger">O consentimento para dados de saúde é necessário para usar o app.</p>}
      <form action={grantConsents} className="mt-6 flex flex-col gap-4">
        <label className="card flex gap-3">
          <input type="checkbox" name="health_data" className="mt-1 size-6 accent-[var(--primary)]" required />
          <span>
            <strong>Tratar meus dados de saúde (obrigatório).</strong>
            <span className="block text-sm text-muted">Anamnese, triagem, treinos, medidas e alimentação, para gerar e acompanhar meus programas. Os dados ficam no banco do app, isolados por usuário.</span>
          </span>
        </label>
        <label className="card flex gap-3">
          <input type="checkbox" name="ai_processing" className="mt-1 size-6 accent-[var(--primary)]" />
          <span>
            <strong>Processamento pelo modelo de IA (opcional).</strong>
            <span className="block text-sm text-muted">
              Um resumo do meu perfil, sem nome, e-mail ou documentos, é enviado ao modelo de IA configurado. No padrão, o modelo roda localmente (Ollama), sem envio a
              terceiros. Sem esta opção, o app funciona para registros e cálculos, mas sem coach e sem geração de programas.
            </span>
          </span>
        </label>
        <label className="card flex gap-3">
          <input type="checkbox" name="photos" className="mt-1 size-6 accent-[var(--primary)]" />
          <span>
            <strong>Guardar fotos de evolução (opcional).</strong>
            <span className="block text-sm text-muted">Fotos ficam em armazenamento privado e nunca são enviadas ao modelo de IA.</span>
          </span>
        </label>
        <p className="text-sm text-muted">Leia a <Link className="underline" href="/privacidade">política de privacidade</Link> e os <Link className="underline" href="/termos">termos de uso</Link>.</p>
        <button className="btn-primary">Continuar</button>
      </form>
    </main>
  );
}
