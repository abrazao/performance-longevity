export const metadata = { title: "Privacidade" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-10 leading-relaxed">
      <h1 className="h1">Política de privacidade (rascunho)</h1>
      <p className="rounded-xl border-l-4 border-warn p-3 text-sm">Rascunho técnico. Deve ser revisado por advogado de proteção de dados antes do lançamento público, junto com o Relatório de Impacto (RIPD).</p>
      <h2 className="h2">Dados tratados</h2>
      <p>Dados cadastrais (e-mail), dados de saúde informados na anamnese, triagem, check-ins, registros de treino, medidas e alimentação. São dados pessoais sensíveis (LGPD, art. 5º, II).</p>
      <h2 className="h2">Base legal e finalidades</h2>
      <p>Consentimento específico e destacado por finalidade (art. 11, I): tratar dados de saúde; processamento pelo modelo de IA; guarda de fotos. A recusa de uma finalidade opcional não impede o uso das demais funções.</p>
      <h2 className="h2">Modelo de IA</h2>
      <p>No padrão, o modelo de IA roda localmente (Ollama), no mesmo servidor ou computador do app, sem transferência internacional. Se outro provedor for configurado, esta política deve informar o provedor, o país e o mecanismo de transferência (Resolução CD/ANPD nº 19/2024).</p>
      <h2 className="h2">Minimização</h2>
      <p>O modelo recebe apenas um resumo do perfil, sem nome, e-mail, data de nascimento ou fotos. Registros de uso guardam só metadados (modelo, tokens, duração), sem conteúdo clínico.</p>
      <h2 className="h2">Seus direitos</h2>
      <p>Exportar todos os dados (JSON) e excluir a conta a qualquer momento, em Conta. A exclusão apaga os dados de todas as tabelas.</p>
      <h2 className="h2">Encarregado (DPO)</h2>
      <p>[Preencher nome e canal de contato do encarregado antes do lançamento.]</p>
    </main>
  );
}
