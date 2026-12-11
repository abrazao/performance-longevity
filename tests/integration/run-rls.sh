#!/usr/bin/env bash
# Cria um banco temporário, aplica o stub do Supabase + migração inicial e roda os testes de RLS.
# Uso: PGUSER=postgres bash tests/integration/run-rls.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")/../.." && pwd)"
DB="pl50_rls_test_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/tests/integration/supabase-auth-stub.sql"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/supabase/migrations/20261210000001_init.sql"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/supabase/migrations/20261211000004_medical_clearance.sql"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$DIR/tests/integration/rls.test.sql"
