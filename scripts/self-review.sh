#!/bin/bash
# 過去に出た不具合の形を差分から拾う（docs/WORKER_RULES.md の「自己点検」）。出たものは人が読んで判断する（誤検出あり）。
# 使い方: scripts/self-review.sh（作業場所の main かまとめ用ブランチから分かれた後の変更）／ scripts/self-review.sh <PR番号>（レビュー）
# 新しい種類の不具合を直したら、ここに検査を1つ足し、WORKER_RULES.md にも1行足す
if [ -z "$1" ] || [ "$1" = "--local" ]; then
  # 基準は main とまとめ用ブランチ（origin/feat/*-cards）のうち、いちばん近いもの。main だけだと、まとめ用ブランチに前から入っている変更まで毎回拾う（2026-12-19）
  B=""; best=""
  for r in origin/main $(git for-each-ref --format='%(refname:short)' 'refs/remotes/origin/feat/*-cards'); do
    b=$(git merge-base "$r" HEAD 2>/dev/null) || continue
    c=$(git rev-list --count "$b..HEAD")
    if [ -z "$best" ] || [ "$c" -lt "$best" ]; then best=$c; B=$b; fi
  done
  [ -n "$B" ] || exit 1
  D=$(git diff "$B"; git ls-files --others --exclude-standard -- server shared scripts public data | while read -r f; do echo "+++ b/$f"; sed 's/^/+/' "$f"; done)
else
  D=$(gh pr diff "$1") || exit 1
fi
add() { printf '%s\n' "$D" | grep -E '^\+[^+]' ; }
n=0; warn() { n=$((n+1)); echo "⚠️ $1"; [ -n "$2" ] && printf '%s\n' "$2" | head -5 | cut -c1-200 | sed 's/^/    /'; }

# 1. 同じ効果の続きを記録の枠なしで積む（#1358）
h=$(add | awk '/pushResumeFrames\(/{l=$0; getline n; print l " " n; next}' | grep -v 'recordScope' | grep -vE 'type: "(summonSequence|finishMagicUse|summonBatchFlush|askBraveBattleContinueInternal)"')
[ -n "$h" ] && warn "pushResumeFrames に直接積んでいる。同じ効果の続きなら pushSameEffectContinuation を使う（#1358）。別の手順なら不要" "$h"

# 2. 中断をまたぐのに対話ありのテストが無い
if add | grep -q 'pushResumeFrames\|pendingChoice ='; then
  printf '%s\n' "$D" | grep -E '^\+\+\+ b/scripts/smoke/' >/dev/null && ! add | grep -q 'interactiveTargets' \
    && warn "中断を足したのに、対話あり（interactiveTargets: true）のテストが無い"
fi

# 3. state に一時欄を書いて後で読む（設計の原則3。#1345 の差し戻し）
h=$(printf '%s\n' "$D" | awk '/^\+\+\+ b\/server\/src\/(type|types\/choice)\.ts/{f=1;next} /^\+\+\+ /{f=0} f&&/^\+[^+]/' | grep -E '^\+\s+[a-zA-Z]+\??:' )
[ -n "$h" ] && warn "GameState・PendingChoice・ResumeFrame に欄が増えた。action か引数で運べないか（原則3）" "$h"

# 4. 汎用の処理に1枚・1場面の特例（#1344 の差し戻し）
h=$(add | grep -E 'cardId === "|\.cardId == "|event === "[a-zA-Z]+" &&' | grep -v 'scripts/smoke')
[ -n "$h" ] && warn "コードに cardId か event 限定の特例がある" "$h"

# 6. 発火基準の作り直し（#1319）
printf '%s\n' "$D" | grep -q '^+++ b/data/fieldevent-fire-baseline.json' && \
  [ "$(printf '%s\n' "$D" | awk '/^\+\+\+ b\/data\/fieldevent-fire-baseline/{f=1;next} /^\+\+\+ /{f=0} f&&/^-[^-]/' | wc -l)" -gt 0 ] && \
  warn "fieldevent-fire-baseline.json から行が消えた（作り直した疑い）"

# 6. お知らせを書き換えた（単位ごとのお知らせは出さない。WORKER_RULES「触らないもの」）
printf '%s\n' "$D" | grep -q '^+++ b/data/announcements.json' && warn "data/announcements.json を変えた。依頼に書いていなければ戻す"

# 7. 外部サイトに取りに行くコード（WORKER_RULES「外部サイトに取りに行かない」）
h=$(printf '%s\n' "$D" | awk '/^\+\+\+ /{code=($0 ~ /\.(ts|js|mjs|py|sh)$/ && $0 !~ /self-review\.sh$|fetch_wiki_cards\.py$/); next} code && /^\+[^+]/' | grep -E 'batspi\.com|battlespirits\.com')
[ -n "$h" ] && warn "batspi.com・battlespirits.com を取りに行くコードがある。写し（docs/design/<弾>_QA.md）を読む" "$h"

# 8. 型に optional の軸を足した（#1268。判別共用体で書けない組み合わせを塞げないか）
h=$(printf '%s\n' "$D" | awk '/^\+\+\+ b\/(server\/src\/types\/|shared\/)/{f=1;next} /^\+\+\+ /{f=0} f&&/^\+[^+]/' | grep -E '^\+\s+[a-zA-Z]+\?:')
[ -n "$h" ] && warn "型に optional の軸が増えた。判別共用体で書けない組み合わせを塞げないか。塞げないなら理由を報告に書く（#1268）" "$h"

# 8b. 候補を調べるだけの所で、払う耐性まで動かす判定を呼んだ（「払う／払わない」の答えを使い切り、ほかのカードの確認が壊れる。12-27 CB07-050）
h=$(printf '%s\n' "$D" | awk '/^\+\+\+ b\/server\/src\/logic\//{f=1;next} /^\+\+\+ /{f=0} f&&/^\+[^+]/' | grep -E '=>.*(isResisted|resistanceAgainst)\(' | grep -viE 'prob|boardResistanceAgainst')
[ -n "$h" ] && warn "候補の絞り込みで isResisted／resistanceAgainst を呼んでいる。調べるだけなら probing: true を渡すか boardResistanceAgainst を使う" "$h"

# 9. 分岐の想定外を無言で素通りさせる（ルニヘル型。想定内を列挙し、それ以外は止める）
h=$(printf '%s\n' "$D" | awk '/^\+\+\+ b\/(server|shared)\//{f=1;next} /^\+\+\+ /{f=0} f&&/^\+[^+]/' | grep -E 'default:\s*(break|return|continue)\b')
[ -n "$h" ] && warn "default で無言に抜けている。想定外の組み合わせなら止める形（テスト・開発は例外、本番はログ＋不発）にできないか。正常な不発なら理由を報告に書く" "$h"

# 10. 頼まれていない共通の処理を変えた（全カードの解決順に効く。12-18 Gemini が【アクセル】のために sequence と choice.ts を変えた）
h=$(printf '%s\n' "$D" | grep -oE '^\+\+\+ b/server/src/logic/(actions/control|choice|designation|derivedSettle|triggers|fieldEventTriggers|stepTriggers|resolveOrder|GameState)\.ts' | sed 's|^+++ b/||')
[ -n "$h" ] && warn "全カードに効く共通の処理を変えた。依頼に書いていなければ戻し、既存の部品（pay・if・sequence の組み合わせ）で書けないかを先に見る" "$h"

# 11. 画面がログの文面を読んで判断している（文面を変えるだけで壊れる。12-18 残したブレイヴの演出）
h=$(printf '%s\n' "$D" | awk '/^\+\+\+ b\/public\//{f=1;next} /^\+\+\+ /{f=0} f&&/^\+[^+]/' | grep -E '\b(view|state|v)\.log\b')
[ -n "$h" ] && warn "画面がログを読んでいる。判断に使うなら、サーバーに知らせ（GameEvent）を足してそれで見分ける" "$h"

# 12. 誰も渡さない引数・欄を足した（入らない引数を足さない。12-18 ユーザー指示）
ROOT=$(git rev-parse --show-toplevel); h=""
if [ ! -f "$ROOT/scripts/check-unused-params.ts" ] || [ ! -d "$ROOT/node_modules/typescript" ]; then
  warn "検査 12（誰も渡さない引数）を回せなかった（main を取り込むか npm install する）。報告に「回せなかった」と書く"
elif [ -z "$1" ] || [ "$1" = "--local" ]; then
  h=$(printf '%s\n' "$D" | npx tsx "$ROOT/scripts/check-unused-params.ts" 2>/dev/null)
else
  W=$(mktemp -d)
  if git fetch -q origin "pull/$1/head" && git worktree add -q --detach "$W" FETCH_HEAD; then
    ln -s "$ROOT/node_modules" "$W/node_modules"
    h=$(cd "$W" && printf '%s\n' "$D" | npx tsx "$ROOT/scripts/check-unused-params.ts" 2>/dev/null)
    git worktree remove --force "$W"
  fi
fi
[ -n "$h" ] && warn "本番のどの呼び出しも渡していない引数・欄がある。要らないなら消す。次の PR で使うなら報告にそう書く" "$h"

# 13. 必須の値を省略できる形にして、実行時に例外で止めている（型で塞ぐ。12-18 takeLifeCores の toInstanceId）
h=$(add | grep -E 'throw new Error\(.*(必須|required)')
[ -n "$h" ] && warn "必須の値を実行時に確かめている。判別共用体か関数の多重定義にして、型で渡し忘れを止められないか" "$h"

# 14. 字下げ・空白が崩れた（4スペース。関数の中にしか書けない return などが行頭から始まる。smoke はファイル直下に for・if を書くので見ない・`Brave}`。12-20 #1649 で exhaustGate.ts の字下げが全行消えた）
h=$(printf '%s\n' "$D" | awk '/^\+\+\+ /{ts=($0 ~ /\.ts$/)} ts' | grep -E '^\+((return|break|continue|case)\b|[A-Za-z0-9_"]\} from |.*[A-Za-z0-9_)"]\? [^:]*[^ ]: )')
[ -n "$h" ] && warn "字下げか空白が崩れている。4スペースで字下げし、記号の前後に空白を入れる" "$h"

# 15. カードの JSON をファイルごと書き直した（空白を無視した差分より、ふつうの差分が大きく膨らむ。12-22 に字下げが全部変わり 29万行の差分になった）
[ -n "$B" ] && for f in $(printf '%s\n' "$D" | awk '/^\+\+\+ b\/data\/.*\.json$/{sub(/^\+\+\+ b\//,"");print}'); do
    a=$(git diff "$B" -- "$f" 2>/dev/null | grep -c '^[-+]'); w=$(git diff -w "$B" -- "$f" 2>/dev/null | grep -c '^[-+]')
    [ "$a" -gt $((w * 3 + 20)) ] && warn "JSON をファイルごと書き直している（差分 $a 行、空白を無視すると $w 行）。元のテキストに行を差し込む形でやり直す" "$f"
done

# 16. 複数行だったコードを1行に詰めた（validate:size の行数に収めるため。12-22 に GameEngine.ts で2回）。続けて消した3行以上を空白抜きでつなぐと、足した1行に丸ごと入る
h=$(printf '%s\n' "$D" | python3 -c '
import re, sys
def flat(t): return re.sub(r"\s+|,(?=\s*[)}\]])", "", t)
f, rem = "", []
for l in sys.stdin.read().split("\n") + [" "]:
    if l.startswith("+++ "): f, rem = l[6:], []
    elif l.startswith("--- "): rem = []
    elif l.startswith("-"): rem.append(l[1:])
    elif l.startswith("+"):
        x = flat(l[1:])
        run = [flat(r) for r in rem]
        if f.endswith(".ts") and len(l) > 120 and any(len("".join(run[i:i+3])) > 60 and "".join(run[i:i+3]) in x for i in range(len(run) - 2)): print(f + ": " + l[1:].strip()[:150])
    else: rem = []
')
[ -n "$h" ] && warn "複数行だったコードを1行に詰めている。元の改行に戻し、行数の上限を超える分は概念ごとに切り出す" "$h"

# 17. 足したカードの効果に、一度も発火していないものがある（12-24 に BS41-053・BS41-031 が2回続けて CI の最後で落ちた）
if [ -z "$1" ] || [ "$1" = "--local" ]; then
  p=$(printf '%s\n' "$D" | sed -nE 's#^\+\+\+ b/scripts/smoke/part([0-9]+)\.ts$#\1#p' | sort -un)
  for f in $(printf '%s\n' "$D" | sed -nE 's#^\+\+\+ b/(data/cards/[A-Z0-9]+-[A-Za-z0-9-]+\.json)$#\1#p' | sort -u); do
    h=$(bash scripts/check-own-coverage.sh "$f" $p 2>&1) || warn "足したカードの効果で、発火していないものがある（${f}）。その効果が動く場面を part に足す" "$h"
  done
fi

# 18. ソースの書き方を見るテスト（トラッシュから直接抜いていないか等）。足した part だけ回すと気づけず CI で落ちる（12-24 の part906）。全部で数秒
if [ -z "$1" ] || [ "$1" = "--local" ]; then
  h=$(grep -lE "readdirSync|readFileSync" scripts/smoke/part*.ts | xargs grep -lE "server/src|shared" | xargs -P 6 -I{} sh -c 'npx tsx {} 2>&1 | grep -E "❌|Error:" | sed "s#^#{}：#"')
  [ -n "$h" ] && warn "コードの書き方の決まりに反している（下のテストが落ちた）" "$h"
fi

# 19. リザーブのコアの数だけを引いている（[ソウルコア]の所在がリザーブに残る。12-28 #2399・12-30 #2496 と同じ種類が3回）
h=$(add | grep -E '\.reserve -= ' | grep -vE '\? 1 : 0|normal')
[ -n "$h" ] && warn "リザーブの数だけを引いている。トラッシュへは payCoresToTrash を使い、置くコアや移動なら[ソウルコア]の所在も動かす" "$h"

# 20. 操作・選択待ちの欄を足したのに、画面の経路の検査の分類表に載せていない（CI の checks だけで落ち、push してから気づいた。12-31 #2565・#2568）
if [ -z "$1" ] || [ "$1" = "--local" ]; then
  h=$(npm run -s audit:ui 2>&1) || warn "画面から届かない操作・欄がある（下の指示どおり、画面を足すか分類表に理由を書く）" "$(printf '%s\n' "$h" | grep '❌')"
fi

echo "検査 $n 件（${1:-作業場所}）。出たものは1件ずつ、当たるなら直し、当たらないなら理由を報告に書く"
