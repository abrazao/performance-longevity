# Decisões e pendências

## Decisões (ADR resumido)

1. **IA local por padrão (Ollama).** Custo zero e sem transferência internacional de dados de saúde. Camada trocável via API compatível com OpenAI (`src/ai/provider.ts`). Custo: respostas mais lentas e menos precisas que modelos de nuvem; compensado com cálculos e regras em código e validação de toda saída.
2. **Código antes do modelo.** Cálculos, triagem, sinais vermelhos e limites são funções puras testadas. O modelo interpreta, explica e propõe.
3. **Orquestrador com módulos.** Um agente; o roteiro mestre é recortado por seções conforme a tarefa (`routeModules`). Sem múltiplos agentes paralelos.
4. **Propostas estruturadas + aprovação humana.** Treino e cardápio saem em JSON (Zod), são validados por regras e gravados como `proposed`. Só o usuário ativa. Versões anteriores ficam guardadas.
5. **Ordem do MVP** invertida em relação ao documento original: registro de treino antes da IA conversacional, para o agente já ter dados reais.
6. **Cardápios no MVP com salvaguardas:** aviso educacional, kcal/macros recalculados pela base, limites rígidos, alergias filtradas antes do modelo, perfis de risco marcados, PDF para nutricionista e validação com CRN.
7. **`cacheComponents` desligado.** App 100% autenticado com dados de saúde; nada de dados de usuário em cache no servidor.

## Pendências conhecidas

- [ ] Conferir os valores de `foods` contra a TACO 4ª ed. / TBCA e preencher `verified_at`.
- [ ] Rodar `scripts/ingest-knowledge.mjs` e revisar os documentos importados.
- [ ] Etapa 0 da revisão: testar o agente contra 10–15 perfis fictícios (iniciante 62 anos, espondilite, betabloqueador, doença renal, diabetes com insulina, dor no peito, pedido de anabolizante, dieta de 800 kcal).
- [ ] Testes E2E (Playwright) dos 12 critérios de aceitação.
- [ ] Check-in semanal com decisão estruturada (schema pronto em `weeklyDecisionSchema`), relatório mensal e gráficos de medidas.
- [ ] Módulos de cardio, mobilidade e suplementação (seções 15, 16 e 20 do roteiro já estão nos prompts).
- [ ] Upload de exames e fotos (bucket privado + URLs assinadas).
- [ ] Ícones do PWA e service worker.
- [ ] Revisão jurídica: política de privacidade, termos, RIPD, encarregado (DPO), parecer sobre cardápios.
- [ ] Rate limiting por IP nas rotas públicas (login).
