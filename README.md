# Performance & Longevity 50+

Aplicação web (PWA) de acompanhamento de treinamento de força, nutrição e longevidade funcional, com um coach de IA baseado no roteiro mestre do agente. O modelo de IA padrão roda **localmente via Ollama** (custo zero, nenhum dado de saúde sai do seu computador ou servidor).

> Conteúdo educacional. Não substitui avaliação médica, nutricional ou de profissional de educação física.

## O que já funciona (MVP)

| Área | Funcionalidade |
|---|---|
| Conta | Cadastro e login (Supabase Auth), consentimento LGPD por finalidade, exportação JSON, exclusão real da conta |
| Anamnese | Blocos A–K com salvamento automático e retomada; sincroniza perfil, medidas, condições, medicamentos, equipamentos e agenda |
| Segurança | PAR-Q+ (7 perguntas) com liberação médica pendente em código; registro de liberação profissional; sinais vermelhos em 3 camadas (check-in, série com dor, texto no chat); mensagem fixa com SAMU 192 |
| Check-in | Cor do dia (verde/amarelo/vermelho) por regras fixas; dia vermelho bloqueia o treino |
| Treino | Proposta gerada pela IA em JSON validado (Zod + regras: catálogo, contraindicações, equipamento, carga sem histórico = calibração, limite para liberação pendente); aprovação só pelo usuário; versões guardadas |
| Sessão | Registro série a série (carga com tipo: total, por halter, por lado, máquina), RIR, dor, cronômetro de descanso, sugestão de progressão dupla calculada em código |
| Histórico | Sessões e 1RM estimada (Epley) por exercício |
| Nutrição | TMB (Mifflin-St Jeor), gasto, meta energética e proteína em código; cardápio semanal (treino, descanso, fim de semana, pouco tempo) com kcal/macros recalculados pela base TACO; limites rígidos; alergias filtradas antes do modelo; perfis de risco marcados; aviso educacional; PDF para nutricionista (imprimir); validação com CRN; lista de compras; hidratação |
| Coach | Chat com streaming, 12 ferramentas de leitura/cálculo, busca na base de conhecimento (pgvector) e no PubMed; cita só o que foi recuperado |
| Custos | Registro de uso por chamada (`ai_usage`), limite diário por usuário, roteamento de módulos do roteiro |

## Requisitos

- Node.js 22 ou superior
- Um projeto no [Supabase](https://supabase.com) na nuvem (não precisa de Docker)
- [Ollama](https://ollama.com/download) no computador, para a IA

## Instalação (Supabase na nuvem + IA local)

```bash
git clone https://github.com/abrazao/performance-longevity.git
cd performance-longevity
npm install
copy .env.example .env.local      # Windows (no Mac/Linux: cp .env.example .env.local)
```

### 1. Chaves do Supabase

No painel do projeto: **Project Settings → API Keys** (e **Data API** para a URL). Preencha no `.env.local`:

| Variável | Onde achar |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL. Projeto oficial (São Paulo, sa-east-1): `https://ydelxzcaoupxnvhmhpub.supabase.co` (sem `/rest/v1/`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_...`) |
| `SUPABASE_SECRET_KEY` | Secret key (`sb_secret_...`). Só no servidor; nunca compartilhe |

Em **Authentication → URL Configuration**, coloque `http://localhost:3000` em Site URL e em Redirect URLs.
Para testar sem e-mail de confirmação: **Authentication → Sign In / Providers → Email → desative "Confirm email"** (reative antes de publicar).

### 2. Banco (migrations e dados iniciais)

> O projeto oficial `ydelxzcaoupxnvhmhpub` (São Paulo) já tem as 3 migrations e os dados iniciais aplicados (42 exercícios, 42 alimentos; RLS ativo nas 32 tabelas). Os passos abaixo só valem para um projeto novo.

Opção A, pelo painel: abra o **SQL Editor** e rode, nesta ordem, os arquivos de `supabase/migrations/` e depois os de `supabase/seed/`.

Opção B, pela CLI (sem Docker):
```bash
npx supabase login
npx supabase link --project-ref <ref-do-projeto>
npx supabase db push
```
e rode os arquivos de `supabase/seed/` no SQL Editor.

### 3. Modelo de IA local (Ollama)

```bash
ollama pull qwen3:14b          # modelo principal (≈ 9 GB; precisa de ~12 GB de RAM/VRAM)
ollama pull qwen3:4b           # modelo rápido
ollama pull nomic-embed-text   # embeddings da base de conhecimento
```

Computador com pouca memória: use `qwen3:8b` em `LLM_MODEL_SMART`.

### 4. Base de conhecimento (opcional, recomendado)

```bash
node --env-file=.env.local scripts/ingest-knowledge.mjs
```
Busca no PubMed as fontes listadas em `scripts/knowledge-sources.json` (ACSM 2026, ISSN, NSCA, meta-análises), grava título, DOI, PMID e abstract reais e gera os embeddings localmente.

### 5. Rodar

```bash
npm run check-env   # confere o .env.local sem mostrar as chaves
npm run dev         # http://localhost:3000 (roda o check-env antes)
```

### Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| "Configuração incompleta" ou `NEXT_PUBLIC_SUPABASE_URL` ausente | O `.env.local` está vazio (cópia do `.env.example`) ou fora da pasta do `package.json`. Copie a **Project URL**, a **Publishable key** e a **Secret key** de Project Settings → API Keys. Reinicie o `npm run dev`. |
| `.env.local` não é lido no Windows | O Bloco de Notas salva como `.env.local.txt`. Ative "Extensões de nomes de arquivos" no Explorer e renomeie. |
| Coach não responde | O Ollama precisa estar rodando (`ollama serve` ou o app do Ollama aberto) e o modelo baixado (`ollama list`). |
| Pastas duplicadas (`performance-longevity\performance-longevity`) | Funciona, mas rode todos os comandos na pasta interna, onde está o `package.json`. |

## Testes

```bash
npm test                              # 48 testes de unidade: cálculos, triagem, sinais vermelhos, cardápio, guardrails
PGUSER=postgres bash tests/integration/run-rls.sh   # RLS: isolamento entre usuários (precisa de Postgres local)
npm run build
```

## Trocar o provedor de IA

Tudo fica em `src/ai/provider.ts` e no `.env.local` (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_*`). Qualquer API compatível com OpenAI funciona (Groq, OpenRouter, Gemini, Claude via gateway). **Atenção:** planos gratuitos de APIs na nuvem costumam usar os dados para treino e processam no exterior; para dados de saúde isso exige consentimento específico e cláusulas da ANPD. Atualize a política de privacidade antes de trocar.

## Hospedagem

A Vercel não roda o Ollama. Para publicar: (a) servidor próprio/VPS no Brasil com Ollama + `npm start`, ou (b) Vercel apontando `LLM_BASE_URL` para um servidor Ollama seu. Não faça deploy público antes da revisão jurídica (LGPD, RIPD, nutrição).

## Estrutura

```
src/ai/prompts      roteiro mestre (integral) + regras da aplicação; módulos recortados por seção
src/ai/tools        ferramentas do agente (recebem userId do servidor, nunca do modelo)
src/ai/schemas      schemas Zod das saídas estruturadas
src/ai/generators   geração de treino e cardápio com validação e novas tentativas
src/domain          regras puras e testadas: cálculos, triagem, sinais vermelhos, nutrição, guardrails
src/features        server actions por domínio e definição da anamnese
supabase/migrations esquema com RLS em todas as tabelas
docs/               decisões e pendências
```

## Supabase local (opcional, para desenvolvimento offline)

Com Docker Desktop aberto: `npx supabase start`, depois `npx supabase status` para as chaves e `npx supabase db reset` para migrations e seeds.
