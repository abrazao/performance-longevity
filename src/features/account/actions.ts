"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/dal";
import { createAdminClient } from "@/lib/supabase/admin";

/** Exclusão real da conta (LGPD art. 18): apaga o usuário de auth.users; todas as tabelas têm ON DELETE CASCADE. */
export async function deleteAccount(form: FormData) {
  const { supabase, userId } = await requireUser();
  if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "EXCLUIR") redirect("/conta?erro=confirmacao");
  const admin = createAdminClient();
  // Arquivos no Storage (documentos de liberação) não são apagados pelo CASCADE: remove antes.
  const { data: files } = await admin.storage.from("medical-documents").list(userId, { limit: 1000 });
  if (files?.length) {
    const { error: rmError } = await admin.storage.from("medical-documents").remove(files.map((f) => `${userId}/${f.name}`));
    if (rmError) redirect("/conta?erro=exclusao");
  }
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) redirect("/conta?erro=exclusao");
  await supabase.auth.signOut();
  redirect("/login?excluida=1");
}
