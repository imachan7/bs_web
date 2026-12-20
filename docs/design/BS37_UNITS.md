# BS37 単位表と部品の表

- 対象：BS37 残り 24枚（`data/staging/BS37.json` 全 88枚から `data/cards/` 実装済み 64枚を除いた全数）・全 41節。
  - 内訳：赤 7枚（12節）・紫 4枚（6節）・緑 3枚（5節）・白 4枚（10節）・黄 3枚（3節）・青 3枚（5節）・多色 0枚（0節）。
- **読み**（公式Q&A・`CONFIRMED_RULES.md`・`TWELVE_GODS.md`・既存実装だけでは決まらず、実装前に確定させたい行）は全 0件（全 41節が公式Q&A・確定規則・同文面の既存カードで確定）。

## 1. 部品の表

### 本当に新しい部品（N）

| ID | 部品 | 使うカード | 組み合わせで書けない理由 |
|:-- |:-- |:-- |:-- |
| N1 | `ConstraintDef` 新種別 `blockSpiritAllCoresToTrash`（「相手のスピリット1体のコアすべてを相手のトラッシュに置かなければブロックできない」、Q6065・Q6066） | BS37-X02 | 既存のブロック要求コストに「相手スピリット1体のコアすべてを相手トラッシュへ送る」型が無く、全員が耐性持ちなら選べずブロック不可となる効果耐性判定込みの専用処理が必要 |
| N2 | 手札の【アクセル】コスト変更継続効果（`accelCostMod`：`whileCombined: "left"`・`heading: "attack"` 対応、`handAbilityEffectiveCost` の総コスト段で減算） | BS37-077 | 既存の `costMod` は召喚・配置・マジック使用専用で、`handAbilityEffectiveCost` にアタック中の継続効果で手札の【アクセル】のコストを-1する器が無い |

### 既存の器に欄・軸を足す（F）

| ID | 部品 | 使うカード | 組み合わせで書けない理由 |
|:-- |:-- |:-- |:-- |
| F1 | `PlayerRuleDef.noBurstActivation.whileOwnAttackerMatches`（自分の指定条件スピリットがアタックしている間だけ相手のバースト発動を禁止する条件軸、Q20582） | BS37-074 | 既存の `PlayerRuleDef.noBurstActivation` は `byEvent` のみで、「自分の合体スピリットがアタックしている間」に限定する軸が無い（`attackStepEndPrevented.attackerFilter` と同型） |
| F2 | `freeSummonFromHand` の相手バウンス誘発軸（`alsoOnReturnByOpponent: true`、Q6023） | BS37-047 | 既存の `freeSummonFromHand` は `ownSpiritDestroyed` 専用で、相手によって手札かデッキに戻るときの誘発に対応していない |

## 2. 単位の表

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
|:-- |:-- |:-- |:-- |
| u01 | BS37-001 BS37-002 BS37-006 BS37-007 BS37-008 BS37-009 BS37-011 BS37-019（赤7枚＋紫バニラ・既存のみ・8枚） | なし | なし |
| u02 | BS37-021 BS37-022 BS37-X02 BS37-024 BS37-032 BS37-074 BS37-067 BS37-068（ブロックコアコスト・合体アタック中バースト封じ＋既存・8枚） | N1・F1 | なし |
| u03 | BS37-038 BS37-042 BS37-046 BS37-047 BS37-048 BS37-057 BS37-058 BS37-077（バウンス誘発召喚・アクセルコスト-1＋既存・8枚） | N2・F2 | なし |
