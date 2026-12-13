#!/usr/bin/env bash
# Лаб Ассистентийг сервер рүү байршуулах / шинэчлэх.
# Хэрэглээ:  ./deploy/push.sh root@СЕРВЕРИЙН_IP            (кодыг шинэчлэх)
#            ./deploy/push.sh root@СЕРВЕРИЙН_IP --with-data (анх удаа: өгөгдөл + n8n-ийг хамт хуулна)
# Шаардлага: серверт Docker суусан, SSH түлхүүрээр нэвтрэх боломжтой, deploy/.env бөглөгдсөн.
set -euo pipefail

TARGET="${1:?Хэрэглээ: ./deploy/push.sh user@host [--with-data]}"
WITH_DATA="${2:-}"
REMOTE_DIR="/opt/lab-assistant"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
N8N_LOCAL="${N8N_LOCAL:-$HOME/n8n-local/.n8n}"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cd "$ROOT"
[ -f deploy/.env ] || { echo "deploy/.env алга. deploy/.env.example-ээс хуулж DOMAIN, ACME_EMAIL-ийг бөглөнө үү."; exit 1; }
[ -f .env ] || { echo ".env алга."; exit 1; }

echo "1/4 Серверт зориулсан n8n workflow-уудыг үүсгэж байна..."
mkdir -p n8n/prod
N8N_OPENAI_CRED_ID=labOpenAiCred001 node n8n/build-workflow.mjs openai >/dev/null && cp n8n/lab-chatbot.workflow.json n8n/prod/
node --env-file=n8n/notify.env n8n/build-notify-workflow.mjs >/dev/null && cp n8n/lab-notify.workflow.json n8n/prod/
LAB_API_URL=http://lab:3000 node --env-file=n8n/notify.env n8n/build-results-workflow.mjs >/dev/null && cp n8n/lab-results.workflow.json n8n/prod/
LAB_API_URL=http://lab:3000 RESULTS_SHEET_NAME="ХЦА 01 сар" RESULTS_WORKFLOW_ID=labResultsFlow02 node --env-file=n8n/notify.env n8n/build-results-workflow.mjs >/dev/null && cp n8n/lab-results-labResultsFlow02.workflow.json n8n/prod/
node --env-file=n8n/notify.env n8n/build-results-workflow.mjs >/dev/null   # локал хувилбаруудыг сэргээх
RESULTS_SHEET_NAME="ХЦА 01 сар" RESULTS_WORKFLOW_ID=labResultsFlow02 node --env-file=n8n/notify.env n8n/build-results-workflow.mjs >/dev/null

echo "2/4 Код хуулж байна → $TARGET:$REMOTE_DIR"
ssh "$TARGET" "mkdir -p $REMOTE_DIR/data $REMOTE_DIR/n8n-data"
rsync -az --delete \
  --exclude node_modules --exclude .git --exclude data --exclude n8n-data \
  --exclude '*.xlsx' --exclude index.html --exclude 'deploy/.env' \
  ./ "$TARGET:$REMOTE_DIR/"
rsync -az deploy/.env "$TARGET:$REMOTE_DIR/deploy/.env"
rsync -az .env "$TARGET:$REMOTE_DIR/.env"

if [ "$WITH_DATA" = "--with-data" ]; then
  echo "3/4 Өгөгдөл хуулж байна (тогтвортой хуулбар)..."
  mkdir -p "$STAGE/data" "$STAGE/n8n"
  sqlite3 data/lab.db ".backup '$STAGE/data/lab.db'"
  cp data/secret.key "$STAGE/data/" 2>/dev/null || true
  cp data/standards-catalog.json "$STAGE/data/" 2>/dev/null || true
  sqlite3 "$N8N_LOCAL/database.sqlite" ".backup '$STAGE/n8n/database.sqlite'"
  cp "$N8N_LOCAL/config" "$STAGE/n8n/config"    # n8n-ийн шифрийн түлхүүр (credential-уудыг уншихад шаардлагатай)
  ssh "$TARGET" "cd $REMOTE_DIR/deploy && (docker compose stop lab n8n 2>/dev/null || true)"
  rsync -az "$STAGE/data/" "$TARGET:$REMOTE_DIR/data/"
  rsync -az "$STAGE/n8n/" "$TARGET:$REMOTE_DIR/n8n-data/"
  ssh "$TARGET" "chown -R 1000:1000 $REMOTE_DIR/data $REMOTE_DIR/n8n-data && chmod 600 $REMOTE_DIR/.env $REMOTE_DIR/data/secret.key $REMOTE_DIR/n8n-data/config 2>/dev/null || true"
else
  echo "3/4 Өгөгдлийг алгаслаа (анх удаа бол --with-data нэмнэ үү)"
fi

echo "4/4 Сервер дээр асааж байна..."
ssh "$TARGET" bash -s <<EOF
set -e
cd $REMOTE_DIR/deploy
docker compose up -d --build
sleep 15
# Серверийн хаягтай workflow-уудыг импортлож, нийтлэх
docker compose exec -T n8n n8n import:workflow --separate --input=/workflows >/dev/null
for id in labChatbotFlow01 labNotifyFlow001 labResultsFlow01 labResultsFlow02; do docker compose exec -T n8n n8n publish:workflow --id=\$id >/dev/null || true; done
docker compose restart n8n
docker compose ps
EOF

DOMAIN=$(grep -E '^DOMAIN=' deploy/.env | cut -d= -f2)
echo
echo "Болсон:  https://lab.$DOMAIN   (сайт)"
echo "         https://n8n.$DOMAIN   (n8n)"
