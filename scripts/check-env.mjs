#!/usr/bin/env node
/**
 * Verifica o .env.local antes do `npm run dev`, sem imprimir valores de chaves.
 * Detecta: arquivo ausente, salvo como .env.local.txt, em outra pasta, cópia não preenchida do .env.example,
 * variáveis vazias e chave trocada.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const cwd = process.cwd();
const errors = [];
const warns = [];
const file = path.join(cwd, ".env.local");

function parse(text) {
  const out = {};
  for (const line of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return out;
}

if (!existsSync(path.join(cwd, "package.json"))) errors.push(`Rode este comando na pasta do projeto (onde está o package.json). Pasta atual: ${cwd}`);

if (!existsSync(file)) {
  const near = readdirSync(cwd).filter((f) => /^\.?env/i.test(f) && f !== ".env.example");
  if (near.some((f) => /\.txt$/i.test(f))) errors.push(`Encontrei ${near.join(", ")}. O Windows salvou com .txt no final: renomeie para .env.local (no Explorer, ative "Extensões de nomes de arquivos").`);
  else if (existsSync(path.join(cwd, "..", ".env.local"))) errors.push(`O .env.local está na pasta de cima (${path.dirname(cwd)}). Mova-o para ${cwd}.`);
  else errors.push(`Arquivo .env.local não encontrado em ${cwd}. Copie o .env.example: copy .env.example .env.local (Windows) ou cp .env.example .env.local`);
} else {
  const text = readFileSync(file, "utf8");
  const env = parse(text);
  const example = existsSync(path.join(cwd, ".env.example")) ? readFileSync(path.join(cwd, ".env.example"), "utf8") : null;
  if (example !== null && text.replace(/\r/g, "") === example.replace(/\r/g, "")) {
    errors.push(".env.local ainda é uma cópia sem alterações do .env.example: as chaves do Supabase estão vazias.");
  }
  const required = {
    NEXT_PUBLIC_SUPABASE_URL: "Project URL (Supabase → Project Settings → API Keys)",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "Publishable key (Supabase → Project Settings → API Keys)",
  };
  for (const [k, where] of Object.entries(required)) {
    const alt = k === "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" ? env.NEXT_PUBLIC_SUPABASE_ANON_KEY : undefined;
    if (!env[k] && !alt) errors.push(`${k} está vazia. Valor: ${where}.`);
  }
  if (env.NEXT_PUBLIC_SUPABASE_URL && !/^https?:\/\//.test(env.NEXT_PUBLIC_SUPABASE_URL)) errors.push("NEXT_PUBLIC_SUPABASE_URL deve começar com http:// ou https://");
  if (env.NEXT_PUBLIC_SUPABASE_URL?.includes("SEU-PROJETO")) errors.push("NEXT_PUBLIC_SUPABASE_URL ainda tem o exemplo SEU-PROJETO. Use a Project URL do seu projeto.");
  if (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_secret_")) errors.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY recebeu a chave secreta. Use a Publishable key; a secreta vai em SUPABASE_SECRET_KEY.");
  if (/127\.0\.0\.1|localhost/.test(env.NEXT_PUBLIC_SUPABASE_URL ?? "")) warns.push("NEXT_PUBLIC_SUPABASE_URL aponta para o Supabase LOCAL (precisa do Docker e de `npx supabase start`). Para usar a nuvem, troque pela Project URL: https://SEU-PROJETO.supabase.co");
  if (!env.SUPABASE_SECRET_KEY) warns.push("SUPABASE_SECRET_KEY vazia: só a exclusão de conta deixa de funcionar.");
  if (!env.LLM_BASE_URL) warns.push("LLM_BASE_URL vazia: usando http://localhost:11434/v1 (Ollama).");
  for (const k of Object.keys(env)) if (/\s/.test(k)) warns.push(`Nome de variável com espaço: "${k}"`);
}

if (warns.length) console.warn("\n⚠  Avisos:\n" + warns.map((w) => "   - " + w).join("\n"));
if (errors.length) {
  console.error("\n✗ Configuração incompleta:\n" + errors.map((e) => "   - " + e).join("\n"));
  console.error("\nPassos: painel do Supabase → Project Settings → API Keys → copie Project URL, Publishable key e Secret key para o .env.local → npm run dev\n");
  process.exit(1);
}
console.log("✓ .env.local OK");
