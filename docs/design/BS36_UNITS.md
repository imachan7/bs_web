# BS36 単位表と部品の表

- 対象：BS36 残り 60枚（全 87枚から実装済み 27枚を除いた全数）・全 111節。
  - 内訳：赤 7枚（12節）・多色 5枚（15節）・紫 8枚（13節）・緑 12枚（22節）・白 11枚（18節）・黄 9枚（16節）・青 8枚（15節）。
- **読み**（公式Q&A・`CONFIRMED_RULES.md`・`TWELVE_GODS.md`・既存実装だけでは決まらず、実装前に確定させたい行）は全 2件：
  1. `BS36-020`（緑 `020-2`）：後半「このスピリットと合体しているスピリット1体を交換できる」— ブレイヴの合体先をこのスピリットへ付け替える処理とし（コア・疲労状態は各スピリットに残し、合体条件を満たすブレイヴのみ対象。異魔神ブレイヴの片側と交換する場合はその片側の合体元だけをこのスピリットに入れ替える）としてよいか。
  2. `BS36-041`（黄 `041-1`）：「このスピリットカードが召喚されるとき、相手のスピリットすべては効果すべてを失う」— 召喚宣言〜コスト支払い〜場に出るまでの召喚手続き中のみ適用（召喚完了後の誘発フェーズでは戻す）としてよいか。

## 1. 部品の表

### 本当に新しい部品（N）

| ID | 部品 | 使うカード | 組み合わせで書けない理由 |
|:-- |:-- |:-- |:-- |
| N1 | 手札からの任意コスト変更（`costMod` 任意化／`handUsageOptions` の選択枝。「コスト5として召喚できる」と本来のコスト召喚の選択） | BS36-007・008・009・010・X01 | 既存の `costMod`（`setCost`）は常に強制適用されるため、本来のコストで召喚する道とコスト5で召喚する道を選べない |
| N2 | 召喚コストに相手リザーブの通常コアを充当できる継続効果（自分のコアと混在可・使った相手コアは相手トラッシュへ、Q5891・Q5892） | BS36-016 | 既存の召喚コスト支払い経路は自分のコアのみが支払い元で、相手リザーブの通常コアを混在して相手トラッシュへ送る器が無い |
| N3 | 合体元交換アクション（`swapCombinedHost`：このスピリットと自分の合体スピリット1体の合体元を入れ替える。異魔神スロット・合体条件対応） | BS36-020 | 既存のブレイヴ合体は未合体ブレイヴとの合体のみで、既に別スピリットと合体しているブレイヴの合体元を入れ替える器が無い |
| N4 | カード種類宣言（5種）＋両トラッシュからのゲーム除外（`exileTrashByCardType`、Q5943〜Q5949） | BS36-X03 | カード種別5択の宣言と、お互いのトラッシュにある該当種別すべてを `removedFromGame` へ移すアクションが無い |
| N5 | 新キーワード【超重装甲】（`superHeavyArmor`：相手の指定色の全カード種別＝スピリット/アルティメット/ブレイヴ/ネクサス/マジックの効果を受けない、Q5950） | BS36-X04 | 既存の【重装甲】（`heavyArmor`）はアルティメットの効果を防がないため、アルティメットを含む全種別の色耐性として独立キーワードが必要 |
| N6 | 召喚手続き中の相手スピリット効果無効化（`suppressOpponentSpiritsDuringSummon`、Q5913） | BS36-041 | 召喚宣言〜コスト支払い〜場出しの区間だけ相手の全スピリットの効果を止める器が無く、場に出た後の常時効果では召喚時制限（《紫煙獅子》等）を止められない |

### 既存の器に欄・軸を足す（F）

| ID | 部品 | 使うカード | 組み合わせで書けない理由 |
|:-- |:-- |:-- |:-- |
| F1 | 「シンボルを持たないブレイヴ」系フィルタ一式（`TargetFilter.combinedWithSymbollessBrave`・`TargetFilter.symbolless`・`CardPick.symbolless`・`condition.combinedWithSymbollessBrave`・`ignoreBraveCondition.braveSymbolless`・`freeSummonFromHandOnOwnSummoned.bravePick`） | BS36-001・004・005・012・021・023・024・028・029・032・037・040・045 | 既存の `combined: true` や `CardPick` にシンボル0ブレイヴを区別する軸が無く、13枚で共通に必要 |
| F2 | `MoveCardsOtherAction`（`dest: "hand"`）の `picks`（1回のオープンから2条件で1枚ずつ手札に加える） | BS36-CP01・CP02 | `picks` は `MoveCardsSummonAction`（`dest: "summon"`）専用で、`dest: "hand"` では型・ハンドラとも未対応 |
| F3 | `paidOriginalCost` 判定のQ&A準拠修正（通常軽減・《彷徨う天空寺院》を許可し、コスト変更・無償を除外、Q5870等） | BS36-007・008・009・010・X01 | 現行 `GameEngine.ts:778` は軽減なしの素払いのみを真としており、通常軽減や《彷徨う天空寺院》を弾く |
| F4 | `pay` の cost で手札に戻したスピリットの直前実効BP（合体BP込み）を `then` の `destroy.budget` へ引数で渡す仕組み（Q5874） | BS36-008 | `return` で場を離れた個体の合体込み実効BPを `destroy` の予算に引き渡す経路が無い |
| F5 | `MoveCardsSummonAction.asPaidOriginalCost`（無償召喚を「本来のコストを支払ったものとして」扱う欄、Q5935） | BS36-X01 | 無償召喚は通常 `paidOriginalCost: false` になるため、召喚先へ `paidOriginalCost: true` を引数で伝える欄が必要 |
| F6 | `triggered.condition.combinedWithBraveFamily`（系統「異魔神」等の指定系統ブレイヴと合体中の条件軸） | BS36-023・X04 | 既存の `whileCombined: true` は合体有無のみで、合体先ブレイヴの系統で絞る軸が無い |
| F7 | `burst.destroyedAsTarget` の同時破壊複数 `destroyedCardIds` 連携（`onlyEventCard` 候補へ全破壊カードを渡す） | BS36-026 | 同時破壊で複数体が落ちた場合、単一の `destroyedCardId` だけでは同時破壊された神皇スピリットを漏れなく候補にできない |
| F8 | `returnToBurst` の `target: "self"` と `pay.cost` 対応（効果によるセットでターン1回制限外、Q5903） | BS36-026 | 既存の `returnToBurst` に `target: "self"` が無く、`pay` のコストとして自身をバーストエリアにセットできない |
| F9 | デッキ内（オープン中含む）の自身のコスト変更（`costMod` `zones: ["deck"]`＋`CardPick.maxCost` 参照、Q5905） | BS36-028（連携 BS36-027） | 既存の `costMod` はデッキ内コスト参照に対応しておらず、デッキオープン時の `CardPick.maxCost` からコスト3扱いを読めない |
| F10 | `IfCond.ownImajinHasTwoSpirits`（自分の場の任意の異魔神ブレイヴに2体合体しているかの条件軸） | BS36-075 | 既存の `braveBothSlots` は発生源が異魔神ブレイヴ自身のとき専用で、マジック等から参照できない |
| F11 | `magicFreeUseFromHandOrTegamoto.allowBurstInsteadOfFlash`（フラッシュ＋バースト両持ちのときバースト発揮を選択可、Q5914・Q5915） | BS36-043 | 既存の `magicFreeUseFromHandOrTegamoto` はフラッシュ効果固定で、バースト効果への切り替え選択肢が無い |
| F12 | `spiritEffectsDisabledGrant` の `condition: { selfHasSoulCore: true }` と `turn: "own"` 軸 | BS36-070 | 既存の `spiritEffectsDisabledGrant` に `condition` が無く、`phaseTurn` はステップ必須のため「自分のターン（全ステップ）」が書けない |
| F13 | `AuraCondition.ownHandAtMost`（`constraint`・`symbolAddGrant`・`triggered.condition` 共通） | BS36-053・054 | 既存の `AuraCondition` には `opponentHandAtLeast` はあるが `ownHandAtMost` が無い |
| F14 | `nexusAsSpiritDuringAttackStep` の `cantCombine`＋発生源喪失時の即時戻し・アタッカー不在バトル継続（Q5974・Q28703） | BS36-XX02 | 既存実装はステップ開始時変換・終了時戻しのみで、合体禁止とステップ途中の即時戻し・アタッカー不在バトル継続に未対応 |

## 2. 単位の表

| 単位 | カード | 新しい部品 | 依存（先にマージ） |
|:-- |:-- |:-- |:-- |
| u01 | BS36-002 BS36-006 BS36-066 BS36-011 BS36-013 BS36-014 BS36-017 BS36-018 BS36-019 BS36-025 BS36-068 BS36-074（既存のみ①・12枚） | なし | なし |
| u02 | BS36-030 BS36-031 BS36-033 BS36-034 BS36-035 BS36-069 BS36-038 BS36-039 BS36-042 BS36-076 BS36-048 BS36-049（既存のみ②・12枚） | なし | なし |
| u03 | BS36-001 BS36-004 BS36-005 BS36-012 BS36-021 BS36-024 BS36-029 BS36-032 BS36-037 BS36-040 BS36-045（シンボルなしブレイヴ系・11枚） | F1 | なし |
| u04 | BS36-007 BS36-008 BS36-009 BS36-010 BS36-X01 BS36-CP01 BS36-CP02（五賢龍帝＋神皇CP・7枚） | N1・F2・F3・F4・F5 | なし |
| u05 | BS36-020 BS36-023 BS36-075 BS36-X04 BS36-050 BS36-051 BS36-055（合体元交換・異魔神・超重装甲＋青既存・7枚） | N3・N5・F6・F10 | u03（F1） |
| u06 | BS36-016 BS36-026 BS36-027 BS36-028 BS36-X03（相手リザーブ支払い・バースト復帰・デッキコスト・除外・5枚） | N2・N4・F7・F8・F9 | u03（F1） |
| u07 | BS36-041 BS36-043 BS36-070 BS36-053 BS36-054 BS36-XX02（召喚時無効・バースト代用・手札枚数・ネクサススピリット化・6枚） | N6・F11・F12・F13・F14 | なし |
