# 超煌臨編の残り：6枚（BS50-RV011・BS51-CP01・BS51-CP06・CB10-053・CB12-014・CB12-CP03）

節ごとの読みは BS50_PLAN_basic・BS51_PLAN_gw・BS51_PLAN_basic・REST_GW_PLAN の該当カード。部品だけここで確定する。

| カード | 確定した形 |
|:--|:--|
| BS50-RV011 | 部品は不要（F50-7 は取り下げ済み）。`grantTrigger`（このターンの間・爪鳥のスピリット/アルティメットすべて・`onAttack`）の中に `timedEffect`（`duration:"battle"`・`playerRule` `noBurstEffectForPid` を `cost`・`cardType` なし）。バーストは発動でき、効果だけ発揮されずトラッシュへ（Q25679） |
| CB10-053 | 部品は不要（F-RG-13 は取り下げ）。`freeSummonFromHand` を2つ：`event:"ownSpiritSummoned"`・`summonedBy:"any"` と `event:"ownSpiritSwappedIn"`・`fromZone:"hand"`、どちらも `subjectFilter.nameContains:"フォーゼ"`（手本 CB06-074-e1a・e1b） |
| CB12-014 | 部品は不要。手本は PLAN の行のとおり |
| CB12-CP03（F-RG-11） | `globalConstraint` の `coresProtected` に、`side:"opponent"`・`filter` 必須・`armorChecked:true`・`exceptSoulCore:true` の形を1つ足す（判別共用体）。`onlyOpponentOfSource` は付けない（効果文に「相手は」が無く、どちらの操作でも取り除けない）。判定 `coreGate.ts` は今の読み方で足りる見込み |
| BS51-CP01（G51-26） | `summonExtraDiscard` に行き先 `dest?: "exclude"` を足す。省略時は今までどおり破棄。除外のときは「手札が破棄された」誘発を起こさず、手札の破棄を止める効果にも掛からない（破棄ではない）。効果による召喚でも除外が要る（「〜しなければ召喚できない」）。【アクセル】には要らない |
| BS51-CP06（F51-30） | 期間つきの `playerRule` `deckMillBonus` がある。`sourceFilter.family` を省略可にし（省略＝フィールドの自分のスピリットすべて）、`alsoExclude?: true`（デッキ除外の枚数にも足す。常時効果側と同じ名前・同じ意味）を足す。重複しないとは書かれていないので、2枚使えば+2（`uniqueByCardId` は「重複しない」カード用に省略可へ） |
