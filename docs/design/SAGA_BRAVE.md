# 神話ブレイヴと【転神】の設計

2026-12-28 作成。**この設計で実装を始めてよい（2026-12-28 今関）。** 画面だけは、試作の写しを見せてから実装する。 対象は [CHOUKOURIN_ERA.md](./CHOUKOURIN_ERA.md) の神話ブレイヴ54枚・【転神】に触れる25枚・神話ブレイヴに触れる69枚。
Q&A の原文は [CHOUKOURIN_GENERIC_QA.md](./CHOUKOURIN_GENERIC_QA.md)。

## 1. 結論

- **神話ブレイヴは、ブレイヴの3つ目の種類にする**（`braveKind: "saga"`）。創界神ネクサスとの合体条件を必須の欄で持つ
- **合体した神話ブレイヴの置き場は今のまま**（`field.combinedBraves`）。創界神ネクサスも `braveRefs` で参照する
- **【転神】した創界神ネクサスは、`field.grandwalkers` に置いたまま印を付ける。`field.spirits` へは移さない**

最後の1つは、[GRANDWALKER.md](./GRANDWALKER.md) §9 の「今の『ネクサスをスピリットとして扱う』と同じ形で足せる」（＝ `field.spirits` へ移す形）を**変える**。理由は §3。

## 2. 神話ブレイヴの決まり

| 決まり | 公式 |
| :-- | :-- |
| 創界神ネクサスとも合体できるブレイヴ。ほかは通常のブレイヴと同じ（召喚・スピリット状態のアタック/ブロックも） | Q1202 |
| 2つの合体条件のどちらかを満たせばよい | Q1203 |
| 創界神ネクサスには、色・コスト・シンボル・【ネクサス合体中】を足す。BP+ と【スピリット合体中】は足さない | Q1204 |
| 創界神ネクサスへ直接合体する召喚では、コアを置けない | Q1206 |
| スピリット状態から創界神ネクサスへ合体するとき、コアは全部**リザーブ**へ（スピリットへの合体は「合体先の上」なので、ここだけ違う） | Q1207 |
| 創界神ネクサスから分離するとき、置くコアは創界神ネクサス以外のフィールド/リザーブから | Q1208 |
| 創界神ネクサスと合体中は、「相手のブレイヴ1つを破壊する」で破壊されない | Q1209 |
| 「『このブレイヴの召喚時』効果は発揮しない」が出ていても、創界神ネクサスへ直接合体したなら発揮する。召喚させる効果の側に「召喚時効果は発揮されない」とあるときは発揮しない | Q1210 |
| どちらかが疲労状態なら、合体した創界神ネクサスは疲労状態 | Q1211 |
| スピリット・アルティメット・創界神ネクサスの間で、直接交換できる | Q1212 |
| 系統「神話」を失っても神話ブレイヴ。通常のブレイヴが系統「神話」を得ても神話ブレイヴではない | Q29236 |
| 異魔神とは一緒に合体できない | Q577 |
| 合体先の創界神ネクサスがフィールドを離れるとき、スピリットのときと同じ。「創界神ネクサスを移す → 残すかの確認 → 誘発」の順で、残さないなら同じ領域へ行く。残すときのコアは、創界神ネクサス以外から置く | 確定規則「場を離れる合体スピリットのブレイヴ」（BRAVE.md §6.3.2）を当てはめた。コアは Q1208 |

```ts
interface SagaBrave extends BraveBase {
    braveKind: "saga"                          // 系統からは推し量らない（Q29236）
    braveCondition: BraveCondition             // スピリット/アルティメットとの合体条件
    nexusBraveCondition: GrandwalkerPick       // 創界神ネクサスとの合体条件。必須（今ある絞り込みの型を使う）
    braveSlots?: never
}
```

`staging` の `nexusBraveConditionText`（54枚・23通り）と `nexusBraveCondition` を検査で照らす。

### 効果をどの合体先で出すか

効果の側に、合体先の種類を書く：【スピリット合体中】＝ `spirit`／【アルティメット合体中】＝ `ultimate`／【スピリット/アルティメット合体中】＝ 両方／【ネクサス合体中】＝ `grandwalker`。今ある `hostKinds` に `"grandwalker"` を1つ足す。
**神話ブレイヴの【〜合体中】では `hostKinds` を必須にする**（省くと、創界神ネクサスと合体中に【スピリット合体中】が働く）。

- 【転神】中の創界神ネクサスは `spirit` と `grandwalker` の両方に当たる（Q1179・Q1205）。`ultimate` には当たらない（Q1189）
- 【ネクサス合体中】の【神技】は、合体先の創界神ネクサスの【神技】として、そのコアで払う。N を変える効果も同じ入口（`grandwalkerSkillCost`）を通す

## 3. 【転神】

### 置き場を移さない理由

| | `field.spirits` へ移す（ネクサスのスピリット化と同じ形） | **`field.grandwalkers` のまま印を付ける** |
| :-- | :-- | :-- |
| スピリットを対象にする効果（受けない。Q1173・Q1187・Q1191） | `field.spirits` を読む約430か所の全部で「転神は除く」が要る | 何も書かなくてよい |
| 創界神ネクサスを対象にする効果（受ける。Q1174） | 創界神を探す所すべてに足す | 何も書かなくてよい |
| コアの支払い・離れるときの行き先（Q1171・Q1172） | 足す | 何も書かなくてよい |
| アタック・ブロック・BP比べ | 書かなくてよい | 足す |
| 「自分のスピリットがいるとき」「アタックしたとき」（満たす。Q1176・Q29456） | 書かなくてよい | 足す |
| 書き忘れたとき | 受けてはいけない効果を受ける | アタックできない・数に入らない |

足す所の方が少なく、忘れても害が小さい。創界神ネクサスを普通のネクサスと別の置き場にしたのと同じ考え方。

### 決まり

| 決まり | 公式 |
| :-- | :-- |
| 創界神ネクサスであり、スピリットでもある。アタック・ブロックができ、BP を持つ | Q1170 |
| 創界神ネクサスを対象にした効果しか受けない。例外は【龍射撃】だけ | Q1173・Q1184・Q1191 |
| 創界神ネクサス以外では破壊されない。BP比べで負けても同じでも残り、相手だけが破壊される | Q1170・Q1175 |
| 【転神】した創界神ネクサスどうしなら、BP の低い方が破壊される | Q1192 |
| 創界神ネクサスを対象にした**スピリットの効果**では破壊されない | Q1185 |
| コアが0個でも消滅しない | Q1186 |
| 通常のブレイヴ・異魔神・《煌臨》・【チェンジ】はできない。スピリットの合体条件だけを満たす神話ブレイヴとも合体できない | Q1177・Q1193 |
| 発揮する効果は、スピリットの効果でもネクサスの効果でもある。どちらかを受けない相手は対象にできない | Q1182・Q1183 |
| 神話ブレイヴの「このスピリット」は自身に当たる。「自分のスピリット」を対象にする効果は当たらない | Q1180・Q1181 |
| 【界放】は、ほかの創界神ネクサスのコアなら使える。自分から自分へは置けない | Q1188 |
| 【超・激突】でも、ブロックしなくてよい | Q1469 |
| 「コア1個をトラッシュに置かなければアタック/ブロックできない」が出ていると、アタック/ブロックできない | Q28727 |
| 対象にされたとき、「自分のスピリットを対象にした」ことにもなる（【真・影武者】で変えられる） | Q1190 |
| 系統はカードのまま | Q30228 |

カードごとの Q&A（原文は `<弾>_QA.md`。SD48・BS48〜51 を読んだ。上の決まりと食い違うものは無い）：

| 決まり | 公式 |
| :-- | :-- |
| 「スピリット」を破壊・疲労・手札に戻す・デッキの下に戻す・BP- する効果は、どれも【転神】中の創界神ネクサスに当たらない | Q7771・Q7799・Q25653 |
| 自分のスピリットを BP+ する効果も当たらない（BS51-020） | Q8052 |
| 【重装甲】以外では防げない疲労効果でも、当たらない | Q20681・Q20704 |
| 神話ブレイヴの【界放】で、ほかの創界神ネクサスから【転神】中の自身へコアを置ける | Q20677・Q20700 |
| 「コアN個以上」の条件は、【転神】のコアを払い終えた後の数で見る | Q20710 |
| 「回復しないスピリット」は、創界神ネクサスを回復させる効果でも回復しない | Q23032 |
| 【転神】のタイミングを変える効果でも、コアはボイドに置く | Q8061 |

### データと状態

効果は1つの部品 `tenshin` にする。14枚の違いは、次の欄で全部書ける：BP（3000／5000／20000）・いつまで（ターン／バトル）・回復しない（BS50-X12）・与える『アタック時』（CB09-CP01〜03・CB12-CP05）。
コアの支払いは【神技】の支払い、「ゲーム中に1回」「タイミング」は起動・ステップ開始時の今の欄を使う。

「いまスピリットとしても扱う創界神ネクサス」は、次の3つの読み方に分け、それぞれ入口を1つにする。

| 読み方 | 入れるか |
| :-- | :-- |
| 戦う（アタック・ブロック・BP比べ・ライフを減らす） | 入れる |
| 数える・反応する（いる・ある・〜したとき） | 入れる |
| 対象にする（選ぶ・すべて） | 入れない |

`battlers()`（563か所）には入れない。対象を選ぶ所も使っているため。

## 4. 画面

新しい画面は作らず、今の操作に合わせる。

| 操作 | 使うもの |
| :-- | :-- |
| 手札から創界神ネクサスへ直接合体する | 今の合体先の選択。創界神ネクサスも光る |
| 合体・分離・交換 | スピリットのブレイヴと同じ操作 |
| 【転神：N】 | 【神技：N】と同じボタン |
| 合体の見え方 | スピリットに重ねるのと同じ重ね方で、創界神ネクサスの横に付ける |
| 【転神】中の見え方 | **スピリットの段に移して見せ、BP を出す**（2026-12-28 今関）。移すのは画面だけで、状態は `field.grandwalkers` のまま（§3）。アタックは普通のスピリットと同じ操作 |

見た目は、実装の前に試作の写しを見せる。

## 5. 間違いを機械で止めること

1. 型：`nexusBraveCondition`・`hostKinds` の書き忘れを型検査で落とす
2. データの検査：系統「神話」のブレイヴは `braveKind: "saga"`、合体条件の文と `nexusBraveCondition`、【〜合体中】の見出しと `hostKinds`、【転神：N】と支払いの N
3. 総当たりのテスト：
   - 神話ブレイヴ54枚を、条件に合う創界神ネクサスへ合体させ、【スピリット合体中】が出ないこと・【転神】すると出ること
   - 【転神】14枚を【転神】させ、「スピリット」を対象にする全カードの効果で動かないこと、アタック・ブロック・BP比べができること
4. `field.combinedBraves` を直接読む229か所を、「創界神ネクサスと合体中のブレイヴも入れる／入れない」で1行ずつ仕分ける（「相手のブレイヴ」を対象にする所は入れない。Q1209）

## 6. 進める順

| 順 | 中身 |
| --: | :-- |
| 1 | 種類の型・合体／分離／交換・`hostKinds`・§5 の4の仕分け |
| 2 | 【ネクサス合体中】の【神技】【神域】 |
| 3 | 【転神】の3つの読み方と `tenshin` |
| 4 | 画面（試作 → 確認 → 実装） |
| 5 | カードを弾ごとに入れる |

## 6.1 【ネクサス合体中】の【神技】【神域】（順2）

- 【ネクサス合体中】の【神技】【神域】は、**合体先の創界神ネクサスが持つ効果**として扱う（Q1204「創界神ネクサスに与えられます」）。「このネクサス」＝合体先
- 神話ブレイヴの `effects` にも `ability`（`"skill"`／`"domain"`／`null`）を書く。`hostKinds` に `"grandwalker"` がある効果では必須（省くと「【神技】発揮後」などに黙って当たらない）
- 「この創界神ネクサスが持つ【神技】／【神域】」を挙げる入口を shared に1つ作る（自分の effects ＋ 合体中の神話ブレイヴの `hostKinds` に `"grandwalker"` を持つ effects。効果の持ち主のカードも一緒に返す）。今 `card(gw.cardId).effects` から `ability` を読んでいる所は全部これを通す
- 〔ターンに1回〕の記録は効果の持ち主（ブレイヴ）の効果 id で持つ。別の創界神ネクサスへ移しても、同じブレイヴの【神技】は同じ1回（**読み**：同じカードの同じ効果なので）。さらに、同じカード名のブレイヴを同じ創界神ネクサスに2つ合体していても、同じ効果は合わせて1回（Q20715「同じカード名のブレイヴから与えられる効果は、別のカードから与えられても、同じ創界神ヘファイストスから発揮する効果になる」）。合体先にも記録を付けて見る

## 7. `field.combinedBraves` 読み取り箇所の仕分け（§5 の4）

創界神ネクサスと合体中のブレイヴを「入れる／入れない」で全読み取り箇所を仕分けた表。「入れない」側の判定はすべて `shared/rules/sagaBrave.ts` の `nonGrandwalkerCombinedBraves` を通す（Q1209・Q599）。

| ファイル | 関数・箇所 | 入れるか | 理由 |
| :-- | :-- | :-- | :-- |
| `server/src/logic/actions/battleFlow.ts` | `removeOneOfAnyTypeHandler` | 入れない | 相手のブレイヴ破壊・バウンス対象（Q1209） |
| `server/src/logic/actions/control.ts` | `pickDestroyAnyBrave` | 入れない | 相手のブレイヴ破壊対象（Q1209） |
| `server/src/logic/actions/pay.ts` | `destroyAny`（pay成立判定） | 入れない | 相手のブレイヴ破壊対象（Q1209） |
| `shared/rules/payResolve.ts` | `destroyAny`（shared pay成立判定） | 入れない | 相手のブレイヴ破壊対象（Q1209） |
| `server/src/logic/actions/keepAndReturnRest.ts` | `fieldSelectableCards` | 入れない | 相手フィールドの残すカード指定対象（Q1209） |
| `server/src/logic/actions/destroyOwnBrave.ts` | `ownBraveCandidates` | 入れない | 自分のブレイヴ破壊対象。**読み**：Q1209 は「相手のブレイヴ」の答えだが、自分の効果でも同じ見方にする |
| `shared/summon.ts` | `combineOwnBraveCandidates`（`alsoCombinedBraves`） | 入れない | 効果で付け替えるブレイヴの対象。**読み**：同上 |
| `server/src/ai/choiceEval.ts` | `scoreOptionChoice`（`hasOppBrave`） | 入れない | 相手ブレイヴ破壊モードの評価（破壊対象外を数えない：Q1209） |
| `shared/rules/sagaBrave.ts` | `nonGrandwalkerCombinedBraves` | 入れない（判定本体） | 創界神ネクサスと合体中のブレイヴを除く共通関数 |
| `server/src/logic/brave.ts` | `attachBrave` / `detachBrave*` / `detachBravesOnLeave*` / `resumeBraveDestroy` / `commitBraveLeave` / `swapImajinSlots` | 入れる | 合体中ブレイヴの実体管理（創界神合体も同じ入口で扱う） |
| `server/src/logic/GameEngine.ts` | `doCombineBrave` / `doDetachBrave` / `doExchangeBrave` | 入れる | 合体・分離・交換の操作対象ブレイヴの検索と移動 |
| `server/src/logic/validateBrave.ts` | `validateCombineBrave` / `validateDetachBrave` | 入れる | 合体・分離の可否検証で操作対象ブレイヴを引く |
| `server/src/logic/braveConditionGate.ts` | `separateBravesLostCondition` / `separateBravesOverLimit` | 入れる | 合体中ブレイヴ数の変化検出とホスト `braveRefs` の実体引き |
| `server/src/logic/derivedSettle.ts` | 派生後始末・破壊待機回収 | 入れる | 場の全個体の後始末・破壊待機の回収 |
| `server/src/logic/actions/braveActions.ts` | 付け替え・分離・合体選択ハンドラ群 | 入れる | 自分のブレイヴの付け替え・分離処理の実体引き |
| `server/src/logic/actions/bounce.ts` | 自分の合体ブレイヴ戻し・破壊待機回収 | 入れる | 自分の合体中ブレイヴの実体引き・破壊待機回収 |
| `server/src/logic/actions/keepAndReturnRest.ts` | 選択ホスト付随ブレイヴ処理（L272/344/380） | 入れる | 選択済みホストの `braveRefs` からの実体引き（ホストは `battlers` のみ） |
| `server/src/logic/actions/destroyOwnBrave.ts` | `destroyOwnBraveHandler`（`hostSelf` 分岐） | 入れる | 発生源ホスト自身の `braveRefs` からの実体引き |
| `server/src/logic/GameState.ts` | `ownerOfInstance` / `fieldInstanceIds` / `findInstanceAnywhere` / `toGameView` / `cardOnField` / `resolveInstanceId` | 入れる | 場の全個体の所在検索・ビュー生成・重複判定 |
| `server/src/logic/gameRestart.ts` | `restartGame` | 入れる | ゲーム再開時の場の全カード回収・初期化 |
| `server/src/logic/debugBoard.ts` | `applyDebugBoard` | 入れる | デバッグ盤面の初期化 |
| `server/src/logic/soulCore.ts` | ソウルコア所在検索 | 入れる | instanceId による個体検索 |
| `server/src/logic/lifeCores.ts` | コア移動元検索 | 入れる | instanceId による個体検索 |
| `server/src/logic/oncePerTurn.ts` | `ownerOf` | 入れる | ターン1回管理の持ち主特定 |
| `server/src/logic/magic/cast.ts` | 発生源持ち主特定 | 入れる | 場の全個体からの持ち主特定 |
| `server/src/logic/activateAbility.ts` | 場にいるか確認・起動元検索 | 入れる | 合体中ブレイヴの起動効果解決（`hostKinds` は `combinedGateOk` で判定） |
| `server/src/logic/RuleValidator.ts` | `validateActivateAbility` | 入れる | 合体中ブレイヴの起動可否判定（`hostKinds` は `combinedGateOk` で判定） |
| `server/src/logic/choice.ts` | 選択結果のブレイヴ解決 | 入れる | 選ばれた instanceId の実体取得 |
| `server/src/logic/exhaustKindSwitch.ts` | 疲労置換の対象集合 | 入れる | ホストの `braveRefs` に紐づく実体取得 |
| `server/src/logic/fieldEventTriggers.ts` | 誘発原因ブレイヴ検索 | 入れる | 発生源 instanceId の実体取得 |
| `server/src/logic/keywords/burst.ts` | 場の同名カード存在判定 | 入れる | 参照（場のカード確認） |
| `server/src/logic/keywords/kourin.ts` | 召喚元個体検索 | 入れる | instanceId による実体取得 |
| `server/src/logic/keywords/accelUse.ts` | アクセル発動元の検索・移動 | 入れる | 自分の場のブレイヴ参照・回収 |
| `server/src/logic/handFreeSummon.ts` | 合体中ブレイヴ状態確認 | 入れる | 自分のブレイヴ実体確認 |
| `server/src/logic/summonPayOff.ts` | 肩代わり対象ブレイヴ検索 | 入れる | 自分のブレイヴ実体取得 |
| `server/src/logic/targetProtectSummon.ts` | 召喚成立確認の盤面数比較 | 入れる | 召喚で場が増えたかの差分確認 |
| `server/src/logic/uTriggerCounter.ts` | 召喚済みカード検索 | 入れる | 場のカード参照 |
| `server/src/logic/voidCoreEffectRepeat.ts` | 場の全個体走査 | 入れる | 継続効果源の走査 |
| `server/src/logic/actions/declare.ts` | 場のカードID一覧 | 入れる | 参照（宣言時の場確認） |
| `server/src/logic/state/continuous.ts` | `applyTimedCopies` / `refreshLevelAsOverrides` / 継続効果走査群 | 入れる | 継続効果の写し・`braveComposite`・`whileCombined` 判定（`hostKinds` で絞り込み） |
| `server/src/logic/state/timedSymbols.ts` | `applyLiveTimedSymbolAdds` / `applyTimedSymbolSets` | 入れる | 期間つきシンボル変更の適用 |
| `server/src/logic/stepTriggers.ts` | ステップ誘発収集 | 入れる | 合体中ブレイヴのステップ誘発収集（`hostKinds` で絞り込み） |
| `server/src/logic/revive.ts` | 合体状態判定・蘇生誘発走査 | 入れる | 合体中ブレイヴの誘発・条件判定（`hostKinds` で絞り込み） |
| `server/src/logic/effectCounters.ts` | 場のコア合計・`ownBraves` 数え上げ | 入れる | 参照・数え上げ（数える・参照は可） |
| `server/src/logic/actions/fireEffect.ts` | 自分のブレイヴの効果再発揮 | 入れる | 自分の合体中ブレイヴの効果参照 |
| `shared/cost.ts` | コスト軽減・増減の効果源走査（4か所） | 入れる | 継続効果源の走査（`hostKinds` は `entryActive` で判定） |
| `shared/rules/activation.ts` | 起動効果ソース検索 | 入れる | instanceId からの実体取得 |
| `shared/rules/allFieldCards.ts` | `allFieldCards` | 入れる | 場の全カード参照 |
| `shared/rules/bp.ts` | `ownFieldNameIncludes` | 入れる | 自分の場のカード名参照（参照は可） |
| `shared/rules/braveExtraCombine.ts` | `combinedBravesOf` | 入れる | 指定ホストの `braveRefs` からの実体引き |
| `shared/rules/constraints.ts` | `onField` | 入れる | 場の存在確認 |
| `shared/rules/effectStop.ts` | `effectSources` / 効果停止判定 | 入れる | 効果源の列挙（`hostKinds` は `combinedGateOk` で判定） |
| `shared/rules/handAbilityCost.ts` | 手札能力コスト軽減源 | 入れる | 継続効果源の走査 |
| `shared/rules/imajin.ts` | 異魔神ブレイヴ判定（3か所） | 入れる | 異魔神ブレイヴの実体引き（神話ブレイヴは非異魔神） |
| `shared/rules/immunity.ts` | 耐性ソース検索・付与 | 入れる | 継続効果源の走査（`hostKinds` で判定） |
| `shared/rules/keywordState.ts` | キーワード付与判定 | 入れる | `whileCombined` 判定（`hostKinds` で判定） |
| `shared/rules/level.ts` | `effectSources` / `bravesOf` / `findFieldInstance` / `fieldCores` | 入れる | 効果源列挙・ホスト参照の実体引き・場の個体検索・コア合計 |
| `shared/rules/lifeToll.ts` | 個体検索 | 入れる | instanceId からの実体取得 |
| `shared/rules/payResolve.ts` | 個体検索（L868） | 入れる | instanceId からの実体取得 |
| `shared/rules/resistance.ts` | 発生源検索（5か所） | 入れる | 効果発生源の特定 |
| `shared/rules/selfCostAs.ts` | `anyBraveOnField` | 入れる | 場にブレイヴがあるかの参照（参照は可） |
| `shared/rules/summonSuppression.ts` | 召喚時抑制判定 | 入れる | ホストが `field.spirits` かを個別確認しており創界神合体は自然に非該当 |
| `shared/rules/symbols.ts` | シンボル計算・シンボル効果源 | 入れる | 継続効果源・ホスト `braveRefs` からの実体引き（Q1204） |
| `shared/rules/targetCandidates.ts` | 個体検索（L221） | 入れる | instanceId からの実体取得 |
| `shared/rules/targetFilter.ts` | 個体検索（L377/386） | 入れる | instanceId からの実体取得 |
| `shared/summon.ts` | 合体・分離・交換の候補計算群 | 入れる | 自分のブレイヴの合体・分離・交換・異魔神判定 |
| `shared/summonPayOff.ts` | 肩代わり対象検索 | 入れる | 自分のブレイヴ実体取得 |
| `server/src/ai/damageCalc.ts` | ダメージ計算の盤面参照 | 入れる | 自分の盤面評価 |
| `server/src/ai/legalMoves.ts` | 合法手列挙（合体・分離・交換・異魔神） | 入れる | 自分の合体中ブレイヴの操作列挙 |
| `server/src/ai/runner.ts` | 盤面ログ出力 | 入れる | 場の全個体表示 |
| `server/src/ai/smartFilter.ts` | 選択候補の実体参照 | 入れる | instanceId からの実体取得 |
| `server/src/ai/strategy.ts` | 戦略評価（カードID・分離/交換評価） | 入れる | 自分の盤面評価 |
| `public/src/main.ts` | 合体・分離・交換の操作対象取得 | 入れる | 自分の操作対象ブレイヴ取得 |
| `public/src/renderer.ts` | 盤面描画・発生源表示 | 入れる | 場の全個体の描画・表示 |
| `public/src/ui/choiceBanner.ts` | 選択バナーのカード表示 | 入れる | 場の全個体の名前・画像取得 |
| `public/src/ui/effectNotice.ts` | 効果通知の所在確認 | 入れる | 場の個体確認 |
| `public/src/ui/fieldCard.ts` | カード描画のブレイヴ参照 | 入れる | 合体ブレイヴ表示 |
| `public/src/ui/payInput.ts` | 分離支払い入力 | 入れる | 分離対象ブレイヴ取得 |
| `public/src/ui/payStages.ts` | 支払い段階の対象表示 | 入れる | 対象ブレイヴ表示 |
| `public/src/ui/paying.ts` | 支払い中カードID取得 | 入れる | 分離対象ブレイヴのカードID取得 |
| `public/src/ui/vfx/queue.ts` | VFX対象一覧 | 入れる | 場の全個体の演出位置取得 |

