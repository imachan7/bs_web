# SD45・SD46・SD47 残り29枚の足りない部品

処理順の表 [SD4547_PLAN_gw.md](./SD4547_PLAN_gw.md) の「足りない部品」だけをまとめたもの。**番号（P-1 など）は表のもの。**
部品の設計は決めていない。形はすべて「案」として書く。
`BS47_PARTS.md` と同じ部品は新しい番号を付けず、既存の番号（**F47-5**）で書いた。

| 番号 | 部品名 | 使うカード・節 | 足りない理由・今ある部品の組み合わせで書けない理由 | 案 |
|:-- |:-- |:-- |:-- |:-- |
| **P-1** | `trashReturnOnNameSummoned` の《煌臨》対応 | `SD45-014`（#1） | 既存の `trashReturnOnNameSummoned`（`server/src/types/effectDefTrigger.ts`）は `family`・`oncePerTurn: true`・`onceScope: "name"` までは持っているが、`server/src/logic/summon.ts` の召喚完了時からしか呼ばれず、`server/src/logic/keywords/kourin.ts` の《煌臨》時には誘発しない | `trashReturnOnNameSummoned` に `alsoOnKourin?: true` を足し、`kourin.ts` の煌臨完了後からも同じ走査を呼ぶ（ターン1回の `onceScope: "name"` 記録は召喚・煌臨で共用） |
| **P-2** | `kourin` のトラッシュからの《煌臨》対応 | `SD45-CP01`（#1） | 既存の `kourin`（`server/src/types/effectDef.ts`）は `alsoFromTegamoto?: true` しか無く、`shared/rules/kourin.ts`・`server/src/logic/keywords/kourin.ts` ともに `from` が `"hand" \| "tegamoto"` 固定のため、トラッシュから《煌臨》で重ねられない | `kourin` に `alsoFromTrash?: true` を足し、候補列挙・実行の `from` に `"trash"` を追加する |
| **P-3** | キーワード `shinhogeki`（【神砲撃】）登録 | `SD46-001`（#3）・`SD46-X02`（#2）※`SD46-CP01`（#2）の「砲撃」一致にも関連 | `shared/keywords.ts` の `KEYWORD_REGISTRY` に `shinhogeki` が無い。本体処理・`keywordRevealCount`・`openedBy`（`keywordLabelContains: "砲撃"`）自体は既存部品で書けるが、【神砲撃】は【砲撃】として扱わない（Q17024）ため独立したキーワード登録が要る | `KEYWORD_REGISTRY` に `shinhogeki: { label: "神砲撃" }` を登録する |
| **P-4** | `usableGrandwalkerSkills` での `e.condition` 判定 | `SD46-CP01`（#4） | 通常の【神技】起動は `e.condition`（`soulCoreIn`＝《封印中》）を見るが、`server/src/logic/grandwalker/skill.ts` の `usableGrandwalkerSkills` は `e.condition` を確認していないため、非封印中でも `BS44-CP01` 等の【界放】からLv2《封印中》【神技：1】を発揮できてしまう（Q24235 違反） | `usableGrandwalkerSkills` 内で `e.condition !== undefined && !activatedConditionMet(...)` を弾くチェックを足す |
| **P-5** | 【謎封印】（`nazofuuin` 登録＋リザーブ[ソウルコア]↔ライフ入れ替え） | `SD47-002`（#2） | `shared/keywords.ts` に `nazofuuin` が無い。また既存の入れ替えアクション `swapLifeSoulCoreWithSelfCore` は「ライフのソウルコア ↔ 自身のコア」の逆向きのみで、「リザーブの[ソウルコア] ↔ ライフのコア1個」を入れ替えるアクションが無い。ライフ増減誘発や「自分のライフ減少後」バーストを起こさず（Q17031）、《封印》として扱う（Q17030）必要がある | `KEYWORD_REGISTRY` に `nazofuuin: { label: "謎封印" }` を登録し、リザーブのソウルコアとライフのコア1個を直接入れ替えるアクション（ライフ増減ログ・誘発・バーストを出さず封印として扱う）を追加する |
| **F47-5** と同じ | `immuneToEffects` の「発生源の色＋種別」組み合わせ絞り | `SD47-007`（#3） | 既存の `immuneToEffects`（`server/src/types/constraintDef.ts`）は発生源の種別単位でしか絞れず、「相手のネクサスすべて＋相手の紫のスピリット」という色＋種別の組み合わせが書けない（`BS47-035` と同一） | `BS47_PARTS.md` の F47-5 の案（`immuneToEffects` に発生源の色＋種別の組み合わせ軸を足す）を共用する |
| **P-6** | `DeckEffectSourceFilter` の「スピリット/創界神ネクサス」OR 指定 | `SD47-CP01`（#2） | `server/src/logic/deckSourceMatch.ts` は `nexusKind` 指定時に無条件で `type === "nexus"` を要求するため、`cardType: ["spirit", "nexus"]` と `nexusKind: "grandwalker"` を併用するとスピリットが弾かれ、通常ネクサスを除いた「自分の緑のスピリット/創界神ネクサス」が書けない | `DeckEffectSourceFilter` に `anyOf?: DeckEffectSourceFilter[]`（または `cardType` への `"grandwalker"` 追加）を足し、`deckSourceMatch.ts` で判定する |
| **P-7** | キーワード `shinhishou`（【神飛翔】）登録 | `SD47-X03`（#2） | `shared/keywords.ts` の `KEYWORD_REGISTRY` に `shinhishou` が無い。本体処理（バトル終了時に1コスト支払いまたは自緑創界神から1コア移動で回復）は既存の `triggered(onBattleEnd)`＋`chooseActionMode(viableOnly: true)`＋`pay` で書ける | `KEYWORD_REGISTRY` に `shinhishou: { label: "神飛翔" }` を登録する |
