# BS51-059 ヴィシュナーガ・カルキの部品（2026-12-31、issue #2554 から移した設計）

## 効果節ごとの書き方

| 節 | 書き方 |
|:--|:--|
| 059-1 | `summonPrelude`（`scope:"self"`・任意）。下の G51-10 |
| 059-2 | `keyword` `heavyArmor` `colors:["red","green","yellow"]` `levels:[1,2,3]`（手本 BS12-030-e1） |
| 059-3 | `constraintGrant` `levels:[3]` `phaseTurn` 自分のアタックステップ・`target:"ownAll"`・`filter:{kinds:["spirit"],keyword:"heavyArmor"}`・`constraint:{type:"unblockableBy",opponentOnly:true,filter:{kinds:["spirit","ultimate"],sameHeavyArmorColorAs:true}}`。下の G51-11 |

## 部品

**G51-11：絞り込みの軸 `sameHeavyArmorColorAs`**
- 【氷壁】版の `sameIceWallColorAs` と同じ形で、`normalizeFilter` で `colorAny` に解決する。色は `heavyArmorColorsOf`。
- 読む場所は `shared/rules/filterNormalize.ts`・`server/src/logic/actions/filter.ts`・`server/src/ai/smartFilter.ts` の3つ。
- `unblockableBy` の `filter` では、基準がブロックされない側のスピリットになること（`maxCostAsSelf` の BS05-084 と同じ基準）。発生源の BS51-059 の色で判定しないように。
- 与えられた【重装甲】や合体中のブレイヴの【重装甲】の色も入ること。
- BS51-054 の `blockerMatchesOwnHeavyArmor` は誘発の条件で、これとは別物。今回はそろえない。

**G51-10：`summonPrelude` で相手の創界神ネクサスのコアを払い、コストを5にする**
- 代価は相手の創界神ネクサスのコア3個をボイドに置くこと。複数あれば、どれから何個取るかは召喚する側が選び、合わせて3個でよい（Q1165 の「コアN個」の数え方）。合わせて3個に足りなければ払えない。3個より少なく払うこともできない。
- `reduceBy` に `{ kind: "setCost"; cost: number }` を足す。引き算でなく置き換え。5にした後で軽減する。コストを上げる効果がある場合の順番は、既存の `costMod` の置き換え（`setTo`）と加算の順にそろえる。
- 払わないときは元のコスト8のまま召喚できる。
- **コストを支払わずに召喚する効果で召喚するときも、手札からなら、払うかどうかを聞く**（Q8100「はい、置けます。」）。召喚は払っても払わなくても行う。手札以外（トラッシュ・手元・デッキ）からの召喚では働かない。
- 無償召喚の経路が今の `summonPrelude` を通っているかは未確認です。通っていなければ共通の入口で1か所だけつなぎ、カードごとの特例にしないでください。既にある BS39-023・BS39-040・BS43-RV004・CB01-052 の挙動は変えない。変わりそうなら、実装せずにここで質問してください。
- 相手の創界神ネクサスが効果を受けない・コアを取り除かれないときは、その分は数えない。

## テスト（part2354）

- コア3個を払って、コスト5から軽減した分で召喚できる／払わずにコスト8で召喚できる
- 2つの創界神ネクサスから1個と2個で払える／合わせて2個なら払えない／自分の創界神ネクサスのコアでは払えない
- 無償召喚の効果で手札から召喚するとき、払える／断っても召喚できる
- 【重装甲：赤】の自分のスピリットが相手の赤のスピリットとアルティメットにブロックされない／青にはブロックされる／BS51-059 自身の指定色が別のスピリットに混ざらない／Lv2 と【重装甲】の無いスピリットではブロックされる

## 追加の決定（2026-12-31、実装役の質問への回答）

1. **案A を、省略できない欄で**。`summonPrelude` に必須の `onFreeSummon: "ask" | "skip"` を足す。BS51-059 は "ask"、公開済みの6枚は全部 "skip"（今の挙動のまま。挙動を変えない）。省略時の既定値は作らない（型検査で書き忘れを止める）。
   - `summonFreeFromHandIndex` では "ask" のものだけ通す。対話の途中で止まるときは、召喚が必ず最後まで進むことをテストする（断ったときも召喚する）。
   - 欄を足すので、公開済み6枚のデータにも "skip" を書く（BS39-023・BS39-040・BS43-RV004・BS46-10thX03・BSC26-018・CB01-052）。
2. **よい**。`fromHandOnly?: true`（「手札にあるこのカードを召喚するとき」と書かれたもの）。BS51-059 だけに書く。
3. **よい**。`takeGrandwalkerCores`（pick 相手・count 3・spread・to void・任意）と、配分欄 `coreAllocations?: { instanceId: string; count: number }[]`。合計がちょうど3でなければ断る。相手の創界神ネクサスが効果を受けない・コアを取り除かれないときは、その分を候補から外す。
4. G51-11 を `resolveSelfRelative` に通すのもよい。

