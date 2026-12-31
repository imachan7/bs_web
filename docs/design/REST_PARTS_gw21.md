# BS51-083 エイジスの盾の部品（2026-12-31、G51-19 の確定）

効果節と処理は `BS51_PLAN_gw.md` の 083-1〜083-3。

| 節 | 書き方 |
| :-- | :-- |
| 083-1 | `reductionAlsoColor`（`scope:"self"`・6色）。手本 BS47-031-e1。カードの色6色は `colors` に入っている |
| 083-2 | `immunityGrant`（`whileCombined:true`・`hostKinds:["spirit"]`・`target:"self"`・`against:"destroy"`・`by:"opponent"`） |
| 083-3 破壊 | `globalConstraint`（`whileCombined:true`・`hostKinds:["grandwalker"]`・`ability:"domain"`・`condition:{grandwalkers:{side:"own",self:true,maxCores:3}}`）の `ownNexusIndestructible`（`selfOnly:true`） |
| 083-3 コア | 同じ外側の欄で `grandwalkerCoreFloorByOpponent`（`pick:{side:"own",self:true}`・`floor:3`） |

## 足りない部品：発生源が合体中のブレイヴのとき、`self`／`selfOnly` を合体先として読む

- 新しい type・欄は作らない。`condition` の `grandwalkers.self` は、もう合体先として読んでいる（`shared/rules/grandwalker.ts` の `grandwalkersCondMet`）。同じ読み方を1つの関数にして、次の場所でも使う。
- `grandwalkerCoreFloorByOpponent`（`shared/rules/grandwalker.ts`）：`matchesGrandwalker` に渡す `src` を合体先にする。
- `hasOwnNexusIndestructible`（`server/src/logic/destroyGate.ts` と `shared/rules/targetCandidates.ts` の2つ）：合体中のブレイヴも発生源として見て、`selfOnly` は合体先と比べる。
- `hasOwnNexusBounceProtection`（`destroyGate.ts`）も同じ走査なので、読み方をそろえる。
- 創界神ネクサスに合体しているブレイヴ以外の挙動は変えない。

## 決まっていること・確かめること

- 止めるのは相手の効果だけ。自分の効果・【神技】のコストは止めない。
- コアの数は、効果がコアを動かす時点で見る。
- 確認中：コア4個以上から、1つの効果でまとめて3個を下回る数を取り除くとき、3個で止まるか。効果文の〔コア3個以下〕を条件として読み、今は止めない形で書く。止める読みなら、コアの方の `condition` を外すだけで変わる。
