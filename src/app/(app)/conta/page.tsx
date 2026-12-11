import Link from "next/link";
import { requireUser, getActiveConsents } from "@/lib/dal";
import { PageHeader, Alert } from "@/components/ui";
import { ConsentToggle } from "./consent-toggle";
import { deleteAccount } from "@/features/account/actions";
import { signOut } from "@/features/auth/actions";

export const metadata = { title: "Conta" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase, userId, email } = await requireUser();
  const consents = await getActiveConsents(userId);
  const sp = await searchParams;
  const { data: events } = await supabase.from("safety_events").select("created_at, source, action").eq("user_id", userId).order("created_at", { ascending: false }).limit(10);
  return (
    <>
      <PageHeader title="Conta e privacidade" subtitle={email ?? undefined} />
      <div className="flex flex-col gap-4">
        <nav className="grid grid-cols-2 gap-3">
          <Link href="/anamnese" className="btn-ghost">Anamnese</Link>
          <Link href="/liberacao" className="btn-ghost">Liberação profissional</Link>
          <Link href="/checkin" className="btn-ghost">Check-in</Link>
          <Link href="/historico" className="btn-ghost">Histórico</Link>
          <Link href="/privacidade" className="btn-ghost">Privacidade</Link>
        </nav>
        <section className="card flex flex-col gap-3">
          <h2 className="h2">Consentimentos</h2>
          <ConsentToggle purpose="health_data" label="Dados de saúde (necessário para usar o app)" granted={consents.has("health_data")} />
          <ConsentToggle purpose="ai_processing" label="Processamento pelo modelo de IA (coach e propostas)" granted={consents.has("ai_processing")} />
          <ConsentToggle purpose="photos" label="Guardar fotos de evolução" granted={consents.has("photos")} />
        </section>
        <section className="card flex flex-col gap-3">
          <h2 className="h2">Seus dados</h2>
          <a href="/api/export" className="btn-ghost">Exportar todos os meus dados (JSON)</a>
          <form action={deleteAccount} className="flex flex-col gap-2 rounded-xl border border-danger p-3">
            <p className="font-semibold text-danger">Excluir conta e todos os dados</p>
            <p className="text-sm text-muted">Ação permanente. Digite EXCLUIR para confirmar.</p>
            {sp.erro === "confirmacao" && <p role="alert" className="text-danger">Digite EXCLUIR exatamente.</p>}
            {sp.erro === "exclusao" && <p role="alert" className="text-danger">Não foi possível excluir agora. Tente novamente.</p>}
            <label htmlFor="cf" className="sr-only">Confirmação</label>
            <input id="cf" name="confirm" className="input" autoComplete="off" />
            <button className="btn-danger">Excluir definitivamente</button>
          </form>
        </section>
        {(events ?? []).length > 0 && (
          <section className="card">
            <h2 className="h2 mb-2">Alertas de segurança registrados</h2>
            <ul className="text-sm">{events!.map((e, i) => <li key={i}>{new Date(e.created_at).toLocaleString("pt-BR")} · {e.source} · {e.action}</li>)}</ul>
          </section>
        )}
        <Alert>Em emergência, ligue 192 (SAMU).</Alert>
        <form action={signOut}><button className="btn-ghost w-full">Sair</button></form>
      </div>
    </>
  );
}
