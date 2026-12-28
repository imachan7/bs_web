# BS49 の足りない部品：創界神に触れる43枚（Wave 1）

処理順の表 [WAVE1_GW_BS49_PLAN.md](./WAVE1_GW_BS49_PLAN.md) の「足りない部品」（`W49-1`〜`W49-24` の24件）をまとめたもの。単位は [WAVE1_GW_BS49_UNITS.md](./WAVE1_GW_BS49_UNITS.md)。
部品の設計は決めていない。形はすべて「案」として書く。

## BS49 に登場する新しいキーワード（軸分け）

BS49 の対象43枚に登場する新しいキーワード・タイプタグを軸（条件・コスト・タイミング・対象・誰が選ぶ）に分けて整理する（汎用Q&Aは `CHOUKOURIN_WORDS_QA.md`・`BS49_QA.md`）。

| キーワード | 条件 | コスト | タイミング | 対象 | 誰が選ぶ | 備考・部品 |
|:--|:--|:--|:--|:--|:--|:--|
| **【星界放：N】**（`10thX01`・`10thX02`・`10thX03`） | 自分の6色の創界神ネクサスにコアがN個以上あり、後続の効果が成立すること（Q7884：相手創界神0個なら置けない） | 自分の6色の創界神ネクサスのコアN個を自分のスピリットに置く（任意、`pay`） | 記載のタイミング（『アタック時』／『相手のリフレッシュステップ』） | 自分の6色創界神ネクサス→自分のスピリット（自身でなくてもよい） | 効果の発動者（自分） | 支払い自体は既存 `takeGrandwalkerCores`（`minColors: 6`, `to: "ownSpirit"`）。表示名追加は **W49-16**（`CHOUKOURIN_WORDS.md` W-1） |
| **【天界放：N】**（`X01`・`X06`） | 自分の指定2色（赤/青）の創界神ネクサスにコア1個以上（不足時も置けるが、N個置けないと「そうしたとき」以降は発揮しない：Q7849）。追加効果は「そうしたとき」成立＋指定色シンボルあり（Q7850） | 任意行動（支払いではない）：自分の指定2色の創界神ネクサスのコアN個をこのスピリットに置く | 記載のタイミング（『アタック時』／『召喚/アタック時』） | 自分の指定2色の創界神ネクサス→このスピリット自身 | 効果の発動者（自分） | 任意コア移動＋不足時あるだけ置き＋複数色 `GrandwalkerPick` は **W49-3**、表示名追加は **W49-16**（個数分岐は既存 `lastGrandwalkerCores`） |
| **【タイプ：華】**（`095`、参照：`053`・`054`・`058`・`CP03`） | メイン/フラッシュ解決後に自分のフィールドに置かれ、フィールドにある間だけ常時効果を発揮（再使用不可：Q25655） | なし（常時効果） | フィールドに置かれている間 | 自分のフィールドの【華】マジック（`typeTag: "華"`） | —（自動適用） | 場置き・枚数参照（`ownFieldMagics`）は既存。「【華】マジック1枚につき黄軽減1つを満たす」は **W49-11**（`CHOUKOURIN_WORDS.md` W-3 連動） |

---

## 足りない部品一覧（`W49-1`〜`W49-24`）

### 【天界放】・【星界放】・任意コア除去・シンボル上限（u02）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-3** | BS49-008・089・X01・X06 | 既存 `takeGrandwalkerCores` に任意実行（`optional?: true`）がなく、`pay` で包むと後続の対象が0体・0枚のときやコア不足時（Q7849：1個しかなくても1個置ける）にコアを置けなくなる。また `GrandwalkerPick.color` が単一 `Color` のみで「赤/青の創界神ネクサス」を書けない | `takeGrandwalkerCores` に `optional?: true`（確認後に0個ならスキップ、不足時はあるだけ置く）と、`GrandwalkerPick` に複数色 OR 条件（`colors?: Color[]`）を足す。「そうしたとき」の個数判定は既存の `EffectCounter` `"lastGrandwalkerCores"` で分岐する（案） |
<<<<<<< HEAD
| **W49-16** | BS49-10thX01・10thX02・10thX03・X01・X06 | `shared/keywords.ts` に【星界放】【天界放】の表示名定義がない（`CHOUKOURIN_WORDS.md` W-1） | `shared/keywords.ts` に `seikaihou`（【星界放】）・`tenkaihou`（【天界放】）を追加する（案） |
=======
| **W49-16** | BS49-10thX01・10thX02・10thX03・X01・X06 | `shared/keywords.ts` に【星界放】【天界放】の表示名定義がない（`CHOUKOURIN_WORDS.md` W-1） | `shared/keywords.ts` に `seikaihou`（【星界放】）・`tenkaifou`（【天界放】）を追加する（案） |
>>>>>>> origin/feat/choukourin-cards
| **W49-17** | BS49-10thX01・X04 | `timedContent` の `symbolAdd`（`countCounter` 指定時）に上限 `max`（最大3個／最大2個）の欄がない | `timedContent` の `symbolAdd`（`countCounter` 側）に `max?: number` を足し、加算時に `Math.min(counted, max)` で頭打ちにする（案） |

### 【星界放】回復不可・重疲労カウント・ブロック終了時神域（u03）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-18** | BS49-10thX03 | `CantRefreshDef`（`server/src/types/cantRefresh.ts`）の `cardType` が `"spirit" \| "nexus"` のみで創界神ネクサス（`"grandwalker"`）を指定できない。また相手リフレッシュステップ開始時の【星界放：3】で「相手の創界神ネクサスが1つ以上あるときだけ支払える（回復状態のみでも可：Q7884）」チェックが要る | `CantRefreshDef` の `cardType` に `"grandwalker"` を足し、リフレッシュステップの創界神回復処理で `cantRefresh` を参照する。開始時ステップ効果で `pay` の実行可否条件に「相手創界神1つ以上」を掛ける（案） |
| **W49-20** | BS49-X10 | `fieldEvent` の `ownSpiritBattleEnded` には `directedByEffectId` はあるが、「ブロックされたバトルの終了時のみ」を絞る `onlyIfBlocked` 条件がない（`ownSpiritBattleEnded` 自体は生存個体のみ発火するため Q23017 には合致） | `fieldEvent` の `ownSpiritBattleEnded` に `onlyIfBlocked?: true` を足し、ブロックが成立していたバトル終了時のみ発火させる（案） |
| **W49-21** | BS49-X03 | 直前の `heavyExhaust` で実際に重疲労させた体数を後続の `lifeCrush` の `countCounter` で参照するカウンタがなく、0体だったときに後続の `pay`（【界放：2】）を不成立にする連動（Q7856）も書けない | `heavyExhaust` の解決で実際に重疲労した体数を `record` に記録し、`EffectCounter`（例：`"lastHeavyExhaustedCount"`）から読めるようにする（案） |

### 【タイプ：華】・楽族オープン（u04）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-11** | BS49-053・095 | 既存 `symbolWhenSummoning`・`reductionGrant` に「自分のフィールドにある【華】を持つマジックカード1枚につき、黄の軽減シンボル1つを満たす」（スピリット召喚＋マジック使用の両方に対応、`CHOUKOURIN_WORDS.md` W-3 連動）がない | `EffectDefCost` にフィールド上の条件一致マジック枚数ぶん指定色の軽減シンボルを満たす常時効果（対象カード種別・系統・`typeTag: "華"` 指定）を足し、`shared/cost.ts` の軽減計算で加算する（案） |
| **W49-12** | BS49-054 | 既存 `revealOpen`＋`moveCards` に「1枠目（AまたはBから該当があれば強制1枚手札回収：Q7820）と同時に、別枠で【華】マジックを好きなだけ `fieldMagic` へ置く（`dest: "fieldMagic"`）」形がない | `moveCards`（`from: "revealed"`）の移動先 `dest` に `"fieldMagic"`（任意枚数 `upTo: "all"`）を足し、1枠目の強制回収（対象があれば0枚不可）と組み合わせて解決できるようにする（案） |

### 裏向き手元のバースト発動・破壊時召喚（u05）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-4** | BS49-023 | 既存バースト発動経路はセット領域と手札（`allowFromHand`）のみで、裏向き手元からのバースト発動（同名ターン1回、バースト不可に従うが手元耐性があれば発動可、「手元使用不可」の影響を受けない、セット中バーストと宣言順解決：Q7784〜Q7787）がない | `burst` 定義に `allowFromTegamotoFaceDown?: { oncePerTurnByName: true }` を足し、バースト条件成立時の発動候補収集に裏向き手元を含める（手元耐性チェック・宣言順キュー合流を含む）（案） |
| **W49-19** | BS49-CP01 | 既存 `freeSummonFromHand`（`event: "ownSpiritDestroyed"`）の `zones` は `"hand" \| "trash" \| "tegamoto"` のみで、裏向き手元（`"tegamotoFaceDown"`）から誘発・召喚できない | `freeSummonFromHand` の `zones` に `"tegamotoFaceDown"` を足し、条件成立時に裏向き手元から固定コスト支払い召喚（＋`then`）を許可する（案） |

### 創界神専用マジックの抑止・デッキ下無効化戻し・直前破棄枚数カウンタ（u06）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-14** | BS49-091・094 | 既存 `suppressOpponentBurst` は相手バースト抑止のみで、「解決の後段で創界神のコア1個をボイドに置くことで、この効果全体で相手の効果は発揮できず、相手のバーストも発動できない」とする後払い抑止（相手誘発効果の取り消し／抑止＋バースト抑止）がない | 効果解決スコープ内で発生した相手誘発・相手バーストの解決を後段の `pay` 成立時にまとめて抑止するアクション（または `suppressOpponentEffectsAndBurst` 枠）を足す（案） |
| **W49-15** | BS49-092 | 既存 `return` の `negateOpponentEffectsDuringResolve: true` が `to: "hand"` にしかなく、`to: "deckBottom"` にない（`SD5054_PARTS.md` F5054-12 と同軸） | `ReturnAction` の `to: "deckBottom"` に `negateOpponentEffectsDuringResolve?: true` を足し、`to: "hand"` と同じ解決中無効化処理（Q25645〜Q25649）を共用する（案） |
| **W49-24** | BS49-032 | 既存 `EffectCounter` に直前に動いたカード（`lastMoved`）のうち `CardPick` に合う枚数を数える型がない（`lastMilled` はデッキ破棄専用で、手札全破棄で破棄した系統：「殻人」の枚数を `takeGrandwalkerCores` の `countCounter` で参照できない） | `EffectCounter` に `{ lastMoved: CardPick }` を足し、`discard` 等が `record.lastMoved` に積んだカードのうち `CardPick` に一致する枚数を返せるようにする（案） |

### コア自由配分・常時手元使用不可・創界神指定デッキ下（u07）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-7** | BS49-027・033 | ボイドからコアを置く際、リザーブ・自分のスピリット・自分の創界神ネクサスを1つの選択肢として選ばせる（`027`）、あるいは複数コアを自身と自分の創界神ネクサス1つへ自由に割り振る（`033`：2-0/1-1/0-2）アクションがない | `placeGrandwalkerCores` にリザーブ/自分スピリットを置き先候補へ含める指定（`orReserve?: true`・`orOwnSpirit?: true`）と、自身＋創界神1つ間の自由配分（`splitWithSelf?: true`）を足す（案） |
| **W49-8** | BS49-031 | 既存 `keepAndReturnRest` の対象ゾーンに `"grandwalker"` がなく、相手の創界神ネクサス2つを指定して残りをデッキ下に戻せない | `keepAndReturnRest` の `zones` に `"grandwalker"` を足し、指定しなかった相手創界神ネクサスを好きな順番でデッキ下に戻せるようにする（案） |
| **W49-9** | BS49-033 | 「相手は手元のカードを使えない」は `timedEffect` 用の `PlayerRuleDef` にしかなく、場の常時効果 `globalConstraint` から掛けられない | `globalConstraint` に `{ type: "opponentCantUseTegamotoCards" }` を足し、既存の `cantUseTegamotoCardsForPid` 判定と合流させる（案） |

### 創界神コア支払い召喚・神託系統サーチ・コア下限拡張（u08）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-5** | BS49-025 | 既存 `flashSummonFromHand` に「1コスト支払うか、自分の創界神ネクサスから1コストをボイドに支払って召喚する」の支払い方式選択がない（`CHOUKOURIN_WORDS.md` W-4 と同軸） | `flashSummonFromHand` のコスト支払い選択肢に「自分の創界神ネクサスのコア1個をボイドに置く」を足す（案） |
| **W49-6** | BS49-026 | `CardPick` に「《神託》条件（`oracle.targets`）に指定系統を含む創界神ネクサスカード」を絞り込む条件がない | `CardPick` に `oracleHasFamily?: string` を足し、カード定義の `oracle` 対象系統から判定する（案） |
| **W49-13** | BS49-087 | 既存 `globalConstraint` の `grandwalkerCoreFloorByOpponent` は `name: string`（自陣営・カード名完全一致）固定で、「系統：「インディーダ」を持つ白1色の創界神ネクサスすべて（両陣営）」を表せない（Q22991） | `grandwalkerCoreFloorByOpponent` の対象指定を `GrandwalkerPick`（`side: "any"`・`family`・`onlyColor` 対応）へ一般化する（案） |

### オープン手元置き・耐性付き手元送り・同時追加回収（u09）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-1** | BS49-007 | ①既存 `openedBy`（`sourceDeckOpen`）の移動先が `"hand"` / `"summon"` のみで `"tegamoto"` がない。②カード自身の常時規則として「効果で召喚するとき《神託》は発揮されない」フラグがない | `openedBy` の移動先に `"tegamoto"` を足し、カード定義または常時効果に `skipOracleOnEffectSummon: true` を足して《神託》誘発時に除外する（案） |
| **W49-2** | BS49-007 | 既存 `reviveOnDestroy`（`toTegamoto: true`）に「この効果は相手の効果を受けない」（破壊時効果無効化を貫通して手元に置かれる：Q7763）フラグがない | `reviveOnDestroy` に `immuneToOpponentEffect?: true` を足し、破壊時効果無効化チェックを素通りして手元置きを適用する（案） |
| **W49-10** | BS49-042 | 発生源側の常時効果で自分の `revealOpen` の追加回収枠（対象すべてを手札に加える＋創界神条件、オープン時点で同時判定：Q7810）を差し込む仕組みがない（`SD5054_PARTS.md` F5054-8 と同軸） | 発生源側の常時効果 `revealOpenExtraPick`（オープン時点で `AuraCondition` を評価し、成立時のみ追加の全回収枠を同時適用する）を足す（案） |

### カード使用の割り込み無効化（u10・単独）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-22** | BS49-X05 | 相手が手札/手元の印刷コスト4以下のカードを使用したとき、対象確認後かつ効果発揮前に、自分のフィールドのマジック2枚除外でただちに効果を無効化しトラッシュに置く割り込み仕組みがない（【神速】・《煌臨》は支払い前に無効化、手札/手元耐性貫通、カード本来のコスト参照：Q7858〜Q7867） | カード使用宣言（マジック・アクセル・煌臨・手札/手元からの召喚/破棄効果）の解決直前に「使用無効化割り込みウィンドウ」を設け、任意コスト支払い成立時に効果を不発にしてカードをトラッシュへ送る（案） |

### 2体同時アタック（u11・単独）

| 番号 | 使うカード | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:--|:--|:--|:--|
| **W49-23** | BS49-X08 | 現行バトルエンジンは単一アタッカー（`attackerId: string`）前提であり、2体同時アタック（宣言・コスト1回分・指定アタック1体制限・1体のみブロック・同時バトル解決・ライフ減少順選択とバースト待機・単体対象効果の選択・他カード誘発1回：Q22997〜Q23013・Q27668）の仕組みがない | バトル状態のアタッカーを配列（1〜2体）対応へ拡張し、同時アタック宣言・1体ブロック上限・解決順選択（未ブロック側ライフ減少＋ブロック側BP比べの同時解決）をバトルステップ全体に通す（案） |
