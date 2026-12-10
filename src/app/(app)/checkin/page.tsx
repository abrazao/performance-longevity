import { requireHealthConsent } from "@/lib/dal";
import { PageHeader } from "@/components/ui";
import { CheckinForm } from "./checkin-form";
import { RED_FLAGS } from "@/domain/safety";

export const metadata = { title: "Check-in" };

export default async function CheckinPage() {
  await requireHealthConsent();
  return (
    <>
      <PageHeader title="Check-in do dia" subtitle="Leva 30 segundos. A cor do dia é calculada por regras fixas, não pela IA." />
      <CheckinForm flags={Object.entries(RED_FLAGS).map(([id, label]) => ({ id, label }))} />
    </>
  );
}
