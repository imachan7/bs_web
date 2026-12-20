# BS37 処理順の表：青

- 対象（3枚・5節）：BS37-067 BS37-068 BS37-077（`data/staging/BS37.json` 88枚から `data/cards/` 実装済み 64枚を除いた残り 24枚のうち青の全3枚）。
- 公式Q&A（`docs/design/BS37_QA.md`）と照合済み。この3枚中Q&Aがあるのは BS37-068（Q6053）・BS37-077（Q20588）の2枚。Q&A・`docs/design/CONFIRMED_RULES.md`・既存実装で決まらない行（**読み**）は 0件。
- 全カード共通：「スピリット」と書かれた節はアルティメットに当たらない（CONFIRMED_RULES §9）。

## BS37-067 エレファント・ギア（スピリット／青／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 067-1 | 効果なし | staging の effect が空。公式Q&Aなし | 効果エントリなし | —（既存） |

## BS37-068 辛の異獣クロヒョウザン（スピリット／青／コスト5）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 068-1 | 「Lv1･Lv2『このスピリットの召喚時』自分のデッキを上から5枚オープンできる。その中のブレイヴカードと、系統：「神皇」を持つスピリットカード1枚ずつを手札に加える。残ったカードは破棄する」：全Lv。召喚されたとき任意で自分のデッキを上から5枚オープンし（相手にも見せる）、その中からブレイヴカード1枚と系統「神皇」を持つスピリットカード1枚を手札に加え、残りをすべてトラッシュに置く。片方しか無ければある方だけを加え、どちらも無ければ5枚とも破棄する | Q6053「はい、相手にもカードを見せてください。」。先例：`BS37-044-e2`（同文面） | 既存 `triggered`（`trigger: "onSummon"`・`levels: [1, 2]`・`optional: true`）＋`sequence`（`keepScope: true`）［`revealOpen` 5枚、`moveCards`（`from: "revealed"`・`count: 1`・`dest: "hand"`・`pick: { cardType: "brave" }`）、`moveCards`（`from: "revealed"`・`count: 1`・`dest: "hand"`・`pick: { cardType: "spirit", family: "神皇" }`）、`moveCards`（`from: "revealed"`・`count: "all"`・`dest: "trash"`）］（ブレイヴとスピリットは排他なので2連 `moveCards` で完結）。足りない部品なし | —（既存） |
| 068-2 | 「【合体時】Lv2『自分のアタックステップ』自分の合体スピリットがアタックしたとき、相手のデッキを上から2枚破棄する。この効果でマジックカードが破棄されたとき、このターンの間、相手はマジックカードを使用できない」：合体中でLv2のとき、自分のアタックステップに自分の合体スピリット（自身も含む）がアタックしたとき強制で、相手のデッキを上から2枚破棄する。その破棄にマジックカードが1枚以上含まれていたなら、このターンの間、相手はマジックカードを使用できない（相手の手札保護がある場合は手札のマジックには効かない） | 効果文。CONFIRMED_RULES §3（93行目）・§8。先例：`BS31-067-e2` | 既存 `fieldEvent`（`event: "anySpiritAttacked"`・`subjectSide: "own"`・`subjectFilter: { combined: true }`・`phase: "attack"`・`turn: "own"`・`levels: [2]`・`whileCombined: true`・`optional: false`）＋`sequence`［`discard`（`from: "deck"`・`side: "opponent"`・`count: 2`）、`if`（`cond: { last: { cardType: "magic" } }`、`then: { type: "timedEffect", duration: "turn", side: "opponent", content: [{ type: "playerRule", rule: { type: "cantUseMagicForPid" } }] }`）］。足りない部品なし | —（既存） |

## BS37-077 象魔神（ブレイヴ／青／コスト4）

| # | 読み（処理順） | 根拠 | 実装 | テスト：動く／動かない |
|:-- |:-- |:-- |:-- |:-- |
| 077-1 | 「【右合体時】『このスピリットのアタック時』コスト4以下の相手のスピリット1体を破壊する。自分の手元の【アクセル】を持つスピリットカード1枚につき、この効果で破壊するコストを+1する」：右合体中のスピリットがアタック宣言したとき強制で、コスト（4＋自分の手元の【アクセル】を持つスピリットカード枚数）以下の相手のスピリット1体を選んで破壊する（手元の【アクセル】スピリットが2枚ならコスト6以下まで破壊） | Q20588「はい、その通りです。」・CONFIRMED_RULES §6・§8・§9 | 既存 `triggered`（`trigger: "onAttack"`・`whileCombined: "right"`・`levels: null`・`optional: false`）＋`destroy`（`count: 1`・`filter: { cost: { max: 4 }, maxCostPer: { counter: { ownTegamotoCards: { cardType: "spirit", hasAccel: true } }, amount: 1 } }`）。足りない部品なし | —（既存） |
| 077-2 | 「【左合体時】『このスピリットのアタック時』自分の手札の【アクセル】のコストを-1する」：左合体中のスピリットがアタックしている間ずっと効く常時効果。自分の手札の【アクセル】の総コストを-1する（軽減シンボルの前に総コストから引き、最小0。アタック中に分離したりバトルが終わったりすると元に戻る） | 効果文。CONFIRMED_RULES §5（142行目：コストの順は①総コスト決定→②軽減シンボル）・§6（169行目：期間の書いていない効果はアタックしている間ずっと効く常時効果）・§8（235行目：アタック中に分離したら消える） | `handAbilityEffectiveCost`（`shared/cost.ts:1389`）は【アクセル】無償化（`findAccelFreeGrant`）と軽減シンボルしか見ず、継続効果で【アクセル】のコストを増減する器が無い。足りない部品：手札の【アクセル】のコストを変更する継続効果（`accelCostMod`：`delta: -1`・`whileCombined: "left"`・`heading: "attack"` 対応。`handAbilityEffectiveCost` で総コスト決定段に反映） | 動く：左合体スピリットのアタック中のフラッシュで、自分の手札の【アクセル】のコストが1下がった値で軽減・支払いできる／動かない：アタック終了後・左合体していないとき・手元にある【アクセル】や通常のスピリット召喚コストには効かない |

## 足りない部品の候補

| 仮ID | 区分 | 名前 | 使うカード | 組み合わせで書けない理由 |
|:-- |:-- |:-- |:-- |:-- |
| N2 | N（新規部品） | 手札の【アクセル】コスト変更継続効果（`accelCostMod`） | BS37-077 | 既存の `costMod` は召喚・配置・マジック使用専用で、`handAbilityEffectiveCost` にアタック中の継続効果で【アクセル】コストを-1する経路が無い |
