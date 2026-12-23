# BS39 部品と実装単位の表

- 対象：`data/staging/BS39.json` 全133枚から `data/cards/` に実装済みの61枚を除いた残り **72枚**（全 **152節**：赤14枚・29節／紫9枚・17節／緑12枚・26節／白15枚・32節／黄8枚・16節／青11枚・22節／多色3枚・10節）。
- 既存の部品だけで書けるカード：**41枚**（`u01`〜`u02` と `u03`〜`u13` の端数枠に集約）。
- 新しい部品（N）：**9個**（`N1`〜`N9`）、既存の器への欄・軸追加（F）：**23個**（`F1`〜`F23`）。
- **読み**（Q&A・`CONFIRMED_RULES.md`・既存実装で決まらない行）：**3件**
  1. 白 `X04-3`（BS39-X04）：手元の複数異魔神ブレイヴの【左合体時】/【右合体時】選択は一括1回か個別か、得たシンボル・効果の持続期間、常時効果（【左合体中】等）も得るか。
  2. 多色 `XX01-1`（BS39-XX01）：《煌臨》の手順の細部（煌臨時のコア・疲労状態・合体ブレイヴ・受けていた効果の引き継ぎ、および場を離れるときの煌臨元カードの行き先）。
  3. 多色 `XX02-1`（BS39-XX02）：XX01-1と同じく《煌臨》の手順の細部（煌臨時の引き継ぎ・離脱時の煌臨元カードの行き先）。

## 1. 部品の表

### 本当に新しい部品（N）

| 番号 | 部品名 | 使うカード・節 | 組み合わせで書けない理由 |
|:-- |:-- |:-- |:-- |
| N1 | バースト条件 `opponentEffectSummoned` と契機召喚個体の受け渡し | BS39-009（009-1） | `BURST_EVENTS` に「相手の効果によるスピリット/ブレイヴ召喚後」が無く、その効果で召喚された個体IDだけをバースト解決へ渡して破壊する経路が無い |
| N2 | `globalConstraint` 新種別 `noBurstMagicThenPay` | BS39-018（018-2） | お互いのバースト解決後のマジック効果発揮（`thenPay`・`burstMagicFreeEffect`）だけを止める制約が無い |
| N3 | 召喚前アクション＋結果による召喚コスト軽減（`summonPrelude`（仮）：`action`（既存 `EffectAction`）と `reduceBy`（`"perCount"`＋数値／`"targetCost"`）） | BS39-023（023-1）・BS39-040（040-1） | 既存の `summonPayOff` は場の発生源自身か合体ブレイヴ1体の単一IDを同期的に破壊/疲労する支払い代替（`shared/summonPayOff.ts`）であり、手札の自身効果で最大5体を選ぶ破壊（040）や、相手スピリットへの強制疲労（装甲・耐性・付け替えを含む既存 `EffectAction` の解決が要る 023）は欄追加では書けない。両者を1枚専用にせず、召喚前アクションと軽減計算を1つの器にまとめる |
| N4 | 手元ブレイヴの色のみを得る継続効果（`colorFromTegamotoBraves`） | BS39-X04（X04-2） | 既存の `colorAs` は固定色かつシンボル色も変えるため、手元ブレイヴから動的に色だけを得る（シンボル色は白のまま）継続効果が無い |
| N5 | 手元の異魔神ブレイヴのシンボル＋左右合体時効果を得るアクション（`gainTegamotoImajinSide`） | BS39-X04（X04-3） | 手元の系統「異魔神」ブレイヴすべてのシンボル追加と、【左合体時】/【右合体時】効果の一括取得・即時アタック時発火・ターン1回共有を行う器が無い |
| N6 | 相手トラッシュから相手フィールドへの無償召喚（`opponentFieldSummonFromOpponentTrash`） | BS39-037（037-1） | 既存の `moveCards` 召喚は自分のフィールドへの召喚専用で、相手のトラッシュから相手フィールドへ無償召喚させコア移動を相手に行わせる経路が無い |
| N7 | `globalConstraint` 新種別 `effectUltimateSummonToll` | BS39-045（045-1） | 効果によるアルティメット召喚時に、持ち主のコスト6以下のアルティメット1体をデッキ下に戻す追加コストを課し、候補無ければ召喚不可とする制約が無い |
| N8 | 対象時疲労による効果耐性（`targetNegateByExhaust`） | BS39-RV019（RV019-2） | 既存の `targetNegateByHandDiscard` は手札破棄専用で、回復状態の自身を疲労させることで相手の効果を受けない耐性器が無い |
| N9 | 《煌臨》基盤一式（置き場：専用ファイル `server/src/logic/keywords/kourin.ts`／`kourin` キーワード・フラッシュ操作・煌臨元管理・『煌臨時』・【煌臨中】） | BS39-XX01（XX01-1〜3）・BS39-XX02（XX02-1〜3） | ソウルコアをトラッシュへ置いて対象スピリットに重ねる《煌臨》操作、`kourinOriginCards` 管理、状態/コア/ブレイヴ引き継ぎ、`onKourin` トリガー、`discardKourinOrigin` コスト、`whileKourin` 条件が未実装（新概念のため専用ファイル `server/src/logic/keywords/kourin.ts` に独立配置する） |

### 既存の器に欄・軸を足す（F）

| 番号 | 既存の器と足す欄・軸 | 使うカード・節 | 理由 |
|:-- |:-- |:-- |:-- |
| F1 | `moveSoulCore` に `from: "life"` 軸 | BS39-003（003-1） | 既存の `from` が reserve/trash/self/field のみで、ライフからソウルコアを移してライフ減少誘発・バーストを起こす経路が無い |
| F2 | `canDirectAttack` にアルティメット指定時追加効果軸 | BS39-004（004-1） | 通常のアルティメットブロックでは発動させず、「この効果でアルティメットを指定したとき」だけ BP+10000 を紐づけるため |
| F3 | `CardPick` に `imajinOnly` 軸 | BS39-006（006-1）・BS39-015（015-1） | 系統を失っても異魔神扱い（Q29235）のため、`isImajinBrave`（`braveSlots` 有無）で判定する軸が必要 |
| F4 | `targetKindsGrant` に `whileCombined`・`phase` 軸 | BS39-006（006-2） | 合体中かつ自分のアタックステップ限定にする条件軸が無い |
| F5 | `fireSoulDrives` に `nameIs`・`maxCount` 軸 | BS39-007（007-2） | 既存は色重複なしで複数体を順に出す専用で、指定カード名1体だけの【ソウルドライブ】を発揮できない |
| F6 | `reviveOnDestroy.cost` に `summonBraveFromHand` 軸 | BS39-RV002（RV002-1） | 手札の異魔神ブレイヴ無償召喚を復活コストとし、破壊待機中スピリットへの直接合体と消滅禁止コア制約を扱うため |
| F7 | `fieldEvent`（`anyBraveSummoned`）に `subjectSide`・`byEffectOnly`・`imajinOnly` 軸 | BS39-RV002（RV002-2）・BS39-RV029（RV029-2） | 自分のブレイヴ限定・効果召喚限定・異魔神限定で絞る軸が無い |
| F8 | `destroy` に `addToSelf:"symbols"` 軸 | BS39-014（014-2） | 既存の `addToSelf:"bpAndSymbols"` はBPも加算するため、シンボル内訳のみをバトル中追加する軸が必要 |
| F9 | `reductionAlsoColor` に `familyFilter` 軸 | BS39-061（061-2） | 手札の対象スピリットカードを系統で絞る軸が無い |
| F10 | `destroy` に `remainRestedIfFilter` 軸 | BS39-068（068-1） | 破壊待機に入った対象のうち系統「神皇」のスピリットだけを疲労状態でフィールドに残す軸が無い |
| F11 | `sokuPaySourceGrant` に `matchShinsokuName` 軸 | BS39-062（062-2） | 通常の【神速】だけでなく《神速封印》・【ソウル神速】の支払い経路でも参照するため |
| F12 | `detachBrave` に2体合体異魔神の片側分離→再合体対応 | BS39-RV010（RV010-1） | 2体合体中の異魔神ブレイヴから片側を分離して別スピリットの空き枠へ合体する経路（Q6326）が必要 |
| F13 | `noReductionBySummonCost` に `cardTypes` 軸 | BS39-025（025-2） | 既存がスピリットカード専用でアルティメットカードを含められない |
| F14 | `lifeGuard`（`globalConstraint` 側）に `per: "turnTotal"` 軸 | BS39-063（063-1） | ネクサスの常時効果で複数アタッカーの合計ライフ減少を1までに制限する軸が無い（`total` は `playerRule` 専用） |
| F15 | `trashReturnAtStep` に `optional`・`then` 軸 | BS39-073（073-1） | 既存が自動回収専用で、手札に戻すことを任意コストとして手札ブレイヴを手元に置く `then` を解決できない |
| F16 | `attackOncePerTurnBySymbolCount` に `atLeast`・`includeUltimate` 軸 | BS39-RV013（RV013-1） | 既存が「ちょうどN個」のスピリット専用で、「2つ以上」かつアルティメット込みを書けない |
| F17 | `reviveOnDestroy` に `alsoOnVanishByOpponent` 軸 | BS39-037（037-2） | 相手による破壊と消滅の両方を1エントリで受けて手札へ戻す欄が無い |
| F18 | `fieldEvent` に `repeatPerN`（3枚につき1回）軸 | BS39-044（044-1） | 既存の `repeatPerCount` は1枚につき1回のみで、破棄枚数÷3（切り捨て）が書けない |
| F19 | 連鎖2段目のシンボル判定スナップショット（`rensaSnapshot`） | BS39-046（046-1） | 1段目のコア置きでLv2になった自身の緑シンボル追加を2段目の連鎖条件に含めない制御（Q6267）が必要 |
| F20 | `noSummonTriggerByCost` に `nexusMaxCost` 軸 | BS39-RV019（RV019-1） | 既存の `includeNexusDeploy` がネクサスに対してコスト上限を適用しないため |
| F21 | `triggerCounterSummon` のガード時効果と `EffectCounter` の `uTriggerAttackerCost` 軸 | BS39-RV020（RV020-1） | ガード成立時の追加アクションとUトリガー発揮アルティメットのコスト参照カウンタが無い |
| F22 | `cantAttackByCost` の `kinds` 軸と `summonLimitByEffectForOpponent` の `from`・`kinds` 軸 | BS39-RV036（RV036-1・RV036-2） | 両陣営アタック不可のアルティメット対応と、手札/手元からのスピリット/アルティメット召喚を合算してターン1枚に制限する軸が無い |
| F23 | `destroy` の `keepOne` 軸と `lifeCrush` の `soulCoreOnly` 軸 | BS39-XX03（XX03-2・XX03-3） | 効果耐性の無い候補から1体を残して他すべてを破壊する軸と、相手ライフのソウルコアだけを狙ってトラッシュへ送る軸が無い |

## 2. 単位の表

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
|:-- |:-- |:-- |:-- |
| u01 | BS39-RV004 BS39-RV005 BS39-RV039 BS39-022 BS39-024 BS39-070 BS39-071 BS39-RV009 BS39-RV040 | なし（既存のみ・9枚） | なし |
| u02 | BS39-030 BS39-072 BS39-RV011 BS39-RV012 BS39-RV041 BS39-RVX04 BS39-RV015 BS39-RV016 BS39-RVX05 | なし（既存のみ・9枚） | なし |
| u03 | BS39-002 BS39-003 BS39-004 BS39-005 BS39-009 | N1・F1・F2 | なし |
| u04 | BS39-006 BS39-007 BS39-008 BS39-015 BS39-060 | F3・F4・F5 | なし |
| u05 | BS39-066 BS39-067 BS39-RV002 BS39-RV029 BS39-RV038 | F6・F7 | なし |
| u06 | BS39-011 BS39-013 BS39-014 BS39-061 BS39-068 | F8・F9・F10 | なし |
| u07 | BS39-017 BS39-018 BS39-021 BS39-062 BS39-RV010 | N2・F11・F12 | なし |
| u08 | BS39-023 BS39-035 BS39-037 BS39-038 BS39-040 | N3・N6・F17 | なし |
| u09 | BS39-025 BS39-026 BS39-027 BS39-063 BS39-073 | F13・F14・F15 | なし |
| u10 | BS39-028 BS39-029 BS39-RV013 BS39-X04 | N4・N5・F16 | なし |
| u11 | BS39-041 BS39-042 BS39-044 BS39-045 BS39-046 | N7・F18・F19 | なし |
| u12 | BS39-043 BS39-RV019 BS39-RV020 BS39-RV023 | N8・F20・F21 | なし |
| u13 | BS39-075 BS39-RV036 BS39-RVX06 BS39-XX03 | F22・F23 | なし |
| u14 | BS39-XX01 BS39-XX02 | N9（《煌臨》専用・置き場 `server/src/logic/keywords/kourin.ts`） | なし |

## 3. rules-check lint の候補の理由

- `BS39_PLAN_blue.md 041-3（BS39-041）` ← 確定規則328行目「疲労状態のスピリットも『疲労させる』の対象に選べる」：効果文に「系統：『十冠』を持つ**回復状態の**自分のスピリット1体を疲労させることで」と明記されており、回復状態の指定がコスト条件そのもののため正当。
