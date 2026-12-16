# 実装する人の決まり（Muse・Gemini・サブエージェント共通）

**依頼を受けたら、作業の前に必ずこの文書を全部読む。** 依頼文に書いていなくても、ここに書いたことは守る。
新しい決まりができたら、依頼文ではなくここに1行足す（依頼文だけに書くと次の依頼で抜ける）。

**この文書の育て方**（依頼者が行う）
- **不具合が起きたら**：直すだけで終わらせず、原因（なぜ書かれ、なぜ検査・レビューをすり抜けたか）を突き止め、再発防止の案（ここへの1行・`scripts/self-review.sh` の検査・道具の変更など）を考えて、**今関と相談してから**入れる。
- **古くなったら落ちる**：ここで名指しするファイル・関数・npm のコマンドが消えたら、CI の `npm run validate:rules` が落ちる。直すのは名指しの方。
- **大きくしない**：上限100行（超えると `validate:rules` が落ちる）。超えたら文書全体を見直し、古くなった行・まとめられる行を消す。見直しても収まらないときは、今関と相談して上限を上げる。
- **週に1回見直す**：依頼者が、この1週間のレビューの指摘と差し戻しを読み、ここに足すもの・もう要らないものを決める。

## 守ること
- **既存の挙動と処理の順番を壊さない。** 依頼に無い順番・判定の時点の変更はしない。必要だと思ったら、変えずに質問する。
- **書かれていない制限を推測で足さない。** 効果文に無い上限・条件を加えない。
- **勝手に簡略化しない。** やむを得ず簡略化したら、報告（PR 本文）の「簡略化」欄に必ず書く。
- 迷った点・仕様の不明点は、勝手に決めずに「質問」欄に書く。
- 設計の3原則（CLAUDE.md）：
  1. 1つの効果は、既存の単純な効果（sequence・filter・pay・if・forEach など）の組み合わせで表す。1枚専用の複合 type を作らない。足りないときだけ、足りない部品1つを作る。
  2. ファイルはゲームの概念ごとに分ける。新しい概念は大きなファイルの末尾に足さず、その概念のファイルを作る。
  3. 情報は state の一時フィールドに「書いてから後で読む」形で運ばず、action か引数で明示的に渡す。汎用の処理に特定の cardId・event だけの特例を入れない。
- コードスタイル：セミコロンなし・4スペース・コメントと文言は日本語。コメントにはコードとカードデータから読み取れない情報だけを書く（裁定の Q番号・確認日、意図的な簡略化とその限界、その形にした理由）。既存コメントの書き方は真似しない。

## 外部サイトに取りに行かない
- **batspi.com（バトスピ Wiki）・battlespirits.com（公式）を直接開かない**（curl・fetch・ブラウザ・WebFetch のどれでも）。頻繁なアクセスで相手のサイトに迷惑をかけたため（2026-12-16）。
- Q&A は `docs/design/<弾>_QA.md` の写しを読む。写しに無いものが要るときは、取らずに「質問」に書く。

## 既存の仕組みを使う（自分で作らない）
| 場面 | 使うもの |
| :-- | :-- |
| 効果の途中で選択待ちになり、**同じ効果の続き**を積む | `pushSameEffectContinuation(state, frames)`（`server/src/logic/GameState.ts`）。記録の枠を引き継ぐ（#1358）。召喚の手順 `summonSequence`・マジックの使用終了など**別の手順**は `pushResumeFrames` のまま |
| 新しいカードを作る | `npx tsx scripts/new-unit-cards.ts data/cards/<単位>.json <cardId>...`。効果以外の値（コスト・色・Lv・BP・系統など）は自動で入る。書くのは effects だけ |
| ヘルパーを探す | `docs/CODEMAP.md` を名前で grep |
| 既存の器（kind/type）を探す | `grep` で `kind: "`・`type: "` を `server/src/type.ts server/src/types` から |

迷ったら、同じ種類の処理をしている既存の箇所を grep で並べ、どれと同じにしたかを報告に書く。

## 触らないもの
- `data/announcements.json`（お知らせ）は、依頼に書いてあるときだけ書く。単位ごと・途中経過のお知らせは出さない（弾などがまとまって入ったときに依頼者が出す）。
- `data/fieldevent-fire-baseline.json` を作り直さない（揺れる効果が落ちて CI がときどき落ちる）。足すのは新しいカードの id を手で1件ずつ。
- `SPEC.md`・`HANDOFF.md`・`CLAUDE.md` は書き換えない。

## 読み方（大きいファイルを丸読みしない）
- `server/src/type.ts`・`server/src/types/effectAction.ts`・`server/src/logic/EffectModules.ts`・`data/cards/*.json` は丸読みしない。grep で行番号を出し、その範囲だけ読む。
- SPEC.md は §2・§3 の必要な所だけ。
- cardId をコードやテストに書くときは、カードデータを grep して ID・名前・色が合うことを確かめる。

## テスト
- 新しいテストは `scripts/smoke/TEMPLATE.md` をコピーして `scripts/smoke/partN.ts` に書く（N は依頼で指定）。
- 書くのは新しい部品と処理順を変えた所だけ。動く場面と動かない場面を1つずつ。
- **中断して続きを積む処理を足したら、対話あり（`interactiveTargets: true`）で選択に答えて再開する場面を1つ入れる**（非対話のテストでは中断が起きず、この種の不具合は見つからない）。
- 直しを一時的に戻すとテストが落ちることを確かめる（戻した後は元に戻す）。

## 完了条件
```
npm run typecheck && npm run validate:cards && npm run validate:notes && npm run validate:gaps && npm run validate:size && npm run validate:rules && npm run codemap:check && npm run build:client
npx tsx scripts/smoke/partN.ts && npx tsx scripts/smoke/part197.ts && npx tsx scripts/smoke/part160.ts && npm run validate:candidates
scripts/self-review.sh
```
- **最後に `scripts/self-review.sh` を回す**（過去の不具合の形を自分の変更から拾う）。出たものは1件ずつ、当たるなら直し、当たらないなら理由を「自己点検」欄に書く。0件でも「自己点検：0件」と書く。
- part197（全 fieldEvent の発火）・part160（継続効果の計測点）・validate:candidates（候補に待機中が混ざらないか）は、CI で何度も落ちた検査なので自分でも回す。
- export を足したら `npm run codemap`、カード効果を実装したら `npm run gaps:update`。
- ❌ や `error TS` が出たら、終了コードが0でも失敗。落ちたまま報告しない。

## 報告（PR 本文。表で最大30行）
- 変更したファイルと、何をどこに足したか
- カード効果なら、効果文を1節ずつ並べ、対応する effects エントリと判定（実装済み／未実装）の表
- テスト：足した場面、直しを戻すと落ちたか、完了条件の結果
- 自己点検（self-review.sh の結果と対応）
- 簡略化（無ければ「なし」）
- 質問（無ければ「なし」）
