#!/bin/bash
# قانون ماندگاری شواهد — پس از هر دسته ثبت: vault gzip + state.json + لاگ شواهد + آشتی‌دهی
# → qa-state/ در مخزن → کامیت + پوش. هیچ نشست بدون پوش موفق بسته نمی‌شود.
set -e
REPO=/home/z/my-project/tarazman-er-release
QA=/home/z/my-project/qa-run
cd "$REPO"
mkdir -p qa-state
gzip -c "$QA/profile/.config/tarazman-er/vault-store.txt" > qa-state/vault-store.txt.gz
cp "$QA/state.json" qa-state/state.json
cp "$QA/logs/qa-evidence.log" qa-state/qa-evidence.log
[ -f "$QA/missing-partners.json" ] && cp "$QA/missing-partners.json" qa-state/missing-partners.json
git add qa-state
git commit -m "qa(evidence): per-batch law — vault.gz + state + log snapshot at $(date -u +%Y-%m-%dT%H:%MZ)" >/dev/null || echo "(nothing new to commit)"
git push origin main 2>&1 | grep -vE "https://|x-access-token" | tail -1
echo "evidence pushed: $(git log --oneline | head -1)"
