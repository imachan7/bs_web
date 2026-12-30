#!/bin/bash
# docs/WORKER_RULES.md が名指しするファイル・関数・npm のコマンドが今もあるかを確かめる（決まりが古くなって嘘をつくのを防ぐ）
cd "$(dirname "$0")/.." || exit 1
R=docs/WORKER_RULES.md; bad=0
while IFS= read -r t; do
    case "$t" in
        *'<'*|*'*'*|partN*|*N.ts) ;;  # 書き方の例
        npm\ run\ *) ;;
        *)  t=${t%%(*}; [[ "$t" =~ ^[a-z]+[A-Z][A-Za-z]*$ ]] || continue  # 関数名（camelCase）だけ
            grep -rqw "$t" server shared || { echo "❌ $R の $t がコードに無い"; bad=1; } ;;
    esac
done < <(grep -o '`[^`]*`' $R | tr -d '`' | sort -u)
for p in $(grep -oE '(scripts|server|shared|data|docs|public)/[A-Za-z0-9_./-]+\.[a-z]+' $R | grep -v 'partN' | sort -u); do
    [ -e "$p" ] || { echo "❌ $R のファイル $p が無い"; bad=1; }
done
for c in $(grep -o 'npm run [a-z:]*' $R | awk '{print $3}' | sort -u); do
    node -e "process.exit(require('./package.json').scripts['$c']?0:1)" || { echo "❌ $R の npm run $c が package.json に無い"; bad=1; }
done
n=$(wc -l < $R); [ "$n" -gt 100 ] && { echo "❌ $R が $n 行（上限100行）。文書全体を見直して古い行を消す・まとめる。収まらなければ上限を上げるか相談する"; bad=1; }
# 「フラッシュ効果を使えない」は shared/rules/flashUse.ts の入口を通す（直接読むと経路ごとに漏れる。#Q11776）
direct=$(grep -rnw timedAllFlashLocked server/src shared public/src | grep -v '^shared/rules/flashUse\.ts:\|^shared/rules/constraints\.ts:')
[ -n "$direct" ] && { echo "❌ timedAllFlashLocked を直接呼んでいる（flashUseDenial を使う）:"; echo "$direct"; bad=1; }
[ $bad = 0 ] && echo "✅ WORKER_RULES.md が名指しするものはすべてある"
exit $bad
