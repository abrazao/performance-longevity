<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Regras permanentes deste projeto

- Idioma da interface e dos textos: português do Brasil.
- **Segurança clínica fica no código, não no modelo.** Triagem (PAR-Q+), sinais vermelhos, cor do dia, limites de cardápio e guardrails de treino estão em `src/domain/` e têm testes em `tests/unit/`. Qualquer mudança nessas regras exige teste novo.
- O modelo nunca aprova nem altera programas. Aprovação é ação do usuário (`approve_training_program`, `approve_nutrition_plan`).
- Ferramentas do agente recebem `userId` do servidor (`src/ai/tools/index.ts`). Nunca aceite `user_id` vindo do modelo ou do cliente.
- Toda tabela nova com `user_id` precisa de RLS (veja o bloco `do $$` da migração inicial) e de um caso em `tests/integration/rls.test.sql`.
- O roteiro mestre (`src/ai/prompts/master-prompt.md`) é a fonte única e não deve ser resumido. Adaptações vão em `app-rules.md`. A versão (`PROMPT_VERSION`) é gravada em cada proposta.
- Não citar estudos de memória: só o que vem de `searchScientificKnowledge` ou `searchPubMed`.
- Dados enviados ao modelo passam por `modelSafeSummary` (sem nome, e-mail, nascimento, fotos).
- Valores da tabela `foods` com `verified_at` nulo precisam ser conferidos contra a TACO/TBCA.
- Nunca faça deploy público nem migração destrutiva sem autorização.
- Comandos: `npm test`, `npm run build`, `bash tests/integration/run-rls.sh`.
