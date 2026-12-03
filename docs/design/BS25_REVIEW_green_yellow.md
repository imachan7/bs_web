# BS25 緑・黄：表記のまとまりの判定（BS25_REVIEW_green_yellow）

- 2026-12-03、見直し役が作成。対象は BS25_PLAN_green.md・BS25_PLAN_yellow.md のカードのうち、data/cards の BS25-d1.json・BS25-d2.json に入っていないカード（緑：019 020 021 022 023 024 025 066 X05／黄：037 038 040 041 042 060 061 069 080）
- 表記のまとまり（bs25_groups.md）の【新】【同型】の文ごとに、同じ処理の既存カードを python3 で効果を実際に出して確かめ、次の3つに分けた
  - **既存で書ける**：手本の効果 id と、写すときに替える所だけ
  - **欄の追加**：既存の器に欄を1つ（少数）足せば書ける
  - **新しい部品**：既存のどれでも書けない
- 方針は BS25_UNITS.md §5・§6 と同じ（表記が違っても「いつ・何をする」が同じなら既存の器に寄せる）

## 判定の表

| 節 | 効果文（短く） | 判定 | 器・手本の効果 id・足す欄 | 理由 |
| :-- | :-- | :-- | :-- | :-- |
| 019-1 | Uトリガーで置かれたらガード | 新しい部品 | タイミング「相手のアルティメットのUトリガーで自分のデッキからトラッシュに置かれたとき」の誘発 | 既存の `onMilledFromDeck` は「デッキ破棄効果」由来だけ（BS14-049-e1 は `by:"opponentEffect"`）。Uトリガーの置かれ方を拾ってガード判定に届ける誘発が無い |
| 020-2 | 【分身】『相手による消滅時』 | 欄の追加 | 器：`triggered`＋`bunshin` アクション（手本 BS22-024-e2・BS23-022-e1）。足す欄：trigger 値「相手によるこのスピリットの消滅時」 | `bunshin` アクションは既存。既存の分身の誘発は召喚時・アタック時・破壊時のみで、`onVanish` に当たる trigger 値は data/cards に1件も無い |
| 021-1 | フラッシュ【神速】 | 既存で書ける | BS02-026-e1（`keyword soku`）。替える所：無し | 前例どおり |
| 021-2 | 相手アタックステップに召喚されたら疲労2体 | 既存で書ける | `triggered onSummon`＋`if{opponentAttackStepNow}`（BS24-103-e2 に実例）＋`exhaust count:2`（BS17・BS01 に実例） | 3部品とも既存 |
| 022-2 | 神速持ちがBP比べて破壊されたら手札に戻す | 既存で書ける | `reviveOnDestroy`。手本 BS06-082-e2（`when{byBattle:true}`・`revived{toHand:true}`）＋P13-16-e1（`optional`）。替える所：filter を `keyword soku`、phaseTurn を attack/opponent、levels を Lv3 | 「BPを比べて破壊された」＝`when byBattle`、「手札に戻す」＝`revived toHand`、「できる」＝`optional`、ステップ限定＝`phaseTurn`。すべて既存欄（計画の「出来事が既存か未確認」は解消） |
| 023-1 | 分身を重ねる・コスト6/BP20000で扱う・分離 | 新しい部品 | 重ねる・分離するアクションと、バトルの間コスト/BP/シンボルを書き換える継続効果 | 既存の分身は「出す」だけ（`bunshin`）。積層の状態がどこにも無い（合体は別物） |
| 023-2 | 分身2体以下のとき全【分身】を発揮 | 既存で書ける | `if`（分身の数）＋`fireEffect bunshinOnly`（BS23-022-e2・BS24-105-e1 に実例）を自分のスピリットすべてに | `fireEffect bunshinOnly` は既存 |
| 024-1 | 召喚時にボイドからコア2個 | 既存で書ける | BS01-061-e1（`placeCores` void→reserve）。count を 2 に | 前例どおり |
| 024-2 | ビャク・ガロウのアタックでライフを減らしたらコアをリザーブへ | 既存で書ける | `fieldEvent ownSpiritDealtLife`＋`subjectFilter`＋`lifeCrush`（手本 BS19-X03-e3）。subjectFilter に `nameContains`＋`kinds:[ultimate]` を使う軸は SD26-007-e2 に実例 | 「アタックでライフを減らした側」の絞り込み subjectFilter が既存（計画の「足りない部品：条件の軸」は既存の組で書ける） |
| 025-1〜025-4 | 神速／BP+5000／連鎖[赤]／連鎖[黄] | 既存で書ける | BS02-026-e1・BS01-004-e1・BS21-003-e2（rensa の if）・BS20-012-e1（ネクサス破壊）・BS21-015-e4（`unblockable from{level}`） | すべて前例どおり |
| 066-1 | バトルしている自分のスピリット/アルティメット BP+2000 | 既存で書ける | `aura bp target ownAll filter{inBattle:true}`（手本 BS21-069-e1）。filter に `kinds:[spirit,ultimate]` を併記する指定は SD28-005-e1 に実例 | 「バトルしている」絞り込み `inBattle` は既存（計画の「未確認」は解消） |
| 066-2 | 緑のアルティメットのUトリガーヒットでトラッシュから回収 | 新しい部品 | タイミング「自分のアルティメットのUトリガーがヒットしたとき」（ネクサスが外から聞く出来事） | SD27-005-e2 は自分のUトリガーの hit 効果で、他のカードの出来事としての「ヒットしたとき」が既存に無い |
| X05-3 | ヒットで剣獣の数だけ疲労 | 既存で書ける | `uTrigger hit exhaust`（手本 BS24-X05-e1）＋`countCounter ownSpirits{family, kinds}`（BS24-038-e1・BS24-084-e1 に実例） | 数える軸（系統・スピリット/アルティメット）は既存 |
| X05-4 | クリティカルでバトル解決時にデッキの下へ | 新しい部品 | 戻すアクションは既存（`return deckBottom`：BS24-111-e1・BS06-080-e2）。クリティカル判定は `hitBonus`（SD23-X01-e1）で書けるが、「バトル解決時にBPを比べる前に発揮する予約」のタイミングが無い | 予約タイミングの部品が要る |
| 037-1 | 相手の効果で破壊されない | 既存で書ける | BS25-028-e1（`immunityGrant target self against destroy`） | 前例どおり |
| 037-2 | 天霊BP+2000／アルティメットがいれば+4000 | 既存で書ける | `aura bp ownAll filter family`（BS08-063-e1）＋`kinds`（SD28-005-e1）＋条件 `ownUltimateAtLeast`（BS24-010-e1 に実例）。「かわりに」は条件付き2つの aura で出し分け | 条件の軸も既存 |
| 037-3 | イスフィールのアタックで2枚ドロー | 既存で書ける | `fieldEvent anySpiritAttacked subjectFilter{nameContains, kinds}`（手本 SD26-007-e2）。draw の count を 2 に、kinds を ultimate に | 「カード名に〇〇を含むアタッカー」の絞り込みは既存 |
| 038-1 | 回復状態では相手のスピリット/マジックの効果で破壊されない | 欄の追加 | 器：`immunityGrant`（手本 BS25-028-e1）。足す欄：「回復状態のときだけ」の条件欄と、`against` を効果の発生源の種類（スピリット/マジック）で指定する欄 | 既存の `immunityGrant` は対象と `against:"destroy"` だけ |
| 038-2 | ドローステップ+1（3体以上・重複しない） | 欄の追加 | 器：`step step:draw`＋`condition ownFamilyCountAtLeast`（手本 BS24-085-e2）。足す欄：「重複しない」＝step 系の器に noStack 欄（`noStackByName` は fieldEvent に実例 P13-16-e2） | 条件は既存、重複しない欄が step 器に無い |
| 038-3 | コアステップ+1（3体以上・重複しない） | 欄の追加 | 器：`coreStepBonus`＋`condition`（手本 BS03-109-e2 `ownFieldHasFamily`）。足す欄：038-2 と同じ noStack 欄 | 条件欄は既存（BS03-109-e2）、重複しない欄が無い |
| 040-1 | BP-5000→初めてBP0でトラッシュから無償召喚 | 既存で書ける | `bpMinus scope battle`（SD23-003-e1）＋`fieldEvent opponentSpiritBpReachedZero firstZeroOfSpiritThisTurn`（SD23-003-e2）＋`moveCards trash→summon`（BS17-X02-e2） | 「ターンで初めてBP0になったとき」の軸は既存 |
| 040-2 | Uトリガーで置かれたカードのコスト+1 | 新しい部品 | Uトリガーの判定で置かれたカードのコストを増減する継続効果 | `costDelta`/`costMod` は場・手札のカード用（BS11-017-e2・BS24-010-e1）。白 BS25-033-2 と共通 |
| 041-1 | BP5000以下のアタックではライフは減らない | 既存で書ける | `triggered onBattleResolve`＋`condition battleOpponentMatches maxBp`＋`playerRule lifeGuard`（手本 SD23-006-e1）。maxBp を 5000 に | ほぼ同文の既存 |
| 041-2 | 天霊のアルティメットすべてコスト+2 | 欄の追加 | 器：`costDelta`（手本 BS11-017-e2）。足す欄：target を「系統天霊の自分のアルティメットすべて」（ownAll＋filter family/kinds）にする欄 | 既存の `costDelta` は `target:"self"` だけ |
| 042-1 | Uトリガー/デッキ破棄で置かれたら破棄無効＋無償召喚 | 欄の追加 | 器：`onMilledFromDeck`（手本 BS14-049-e1：`by:"opponentEffect"`・`then:"summonThisSpiritFree"`・`thenProtectDeckThisTurn`）。足す欄：`by` に「相手のUトリガー」の値 | Uトリガー由来の置かれ方を拾う欄が無い |
| 042-2 | 相手の効果でデッキは破棄されない | 既存で書ける | `playerRule noDeckMill`（BS17-070-e1 に `by` 欄の実例、BS20 に常時型）。「相手の効果限定」は `by` で指定 | 前例どおり |
| 042-3 | アルティメットがいる間BP+10000 | 既存で書ける | `aura bp self`＋`condition ownUltimateAtLeast`（条件は BS24-010-e1、aura condition は BS03-055-e1 の形） | 条件の軸は既存 |
| 060-2 | ヒットで「ライフを減らしたらコアをライフへ」の待機 | 既存で書ける | `uTrigger` の hit に `timedEffect grantTrigger`（grantTrigger は BS21-003-e2 に実例）で `onLifeDealt`→`placeCores void→life`（BS07-040-e2）を duration battle で張る | 待機の誘発は grantTrigger で書ける |
| 060-3 | 【光芒】 | 既存で書ける | `keyword kobo`（手本 SD23-010-e3）。アルティメット対応は計画どおり `resolveKoboOnBattleEnd` の対象に ultimates を足す | 前例どおり |
| 061-2 | より低いLvの相手からブロックされない | 既存で書ける | 手本 SD23-X01-e1（`uTrigger` hit の `timedEffect unblockable from{kinds, fromLowerLevelSelf, opponentOnly}` duration battle）。levels を [4] に | ほぼ同文の既存（計画の「足りない部品：ブロッカーの Lv 軸」は `fromLowerLevelSelf` で解消） |
| 069-1 | デッキ上から3枚まで裏向きで下に置く | 既存で書ける | `placeUnderSelf from deck upTo`（手本 BS23-018-e1・BS19-X02-e1）。「まで」＝`upTo` | 前例どおり |
| 069-2 | 下のカードを破棄して置かれた札のコスト+2 | 新しい部品 | 040-2 と同じ「Uトリガーで置かれたカードのコスト増減」の継続効果＋`pay`（下のカード破棄） | コスト増減の部品が要る（pay 側は既存） |
| 080-1 | Uトリガー/デッキ破棄で置かれたら手札に戻る＋破棄無効 | 欄の追加 | 器：`onMilledFromDeck`（手本 BS14-049-e1）。足す欄：`by` に「相手のUトリガー」、`then` に「手札に戻る」の値 | 042-1 と共通の欄 |
| 080-2 | フラッシュ BP-3000＋ドロー | 既存で書ける | `bpMinus`（SD23-003-e1）＋`draw` | 前例どおり |

## 要約

- 既存で書ける：21行（025-1〜025-4 を1行にまとめたので節数は24）
- 既存の器に欄を足せば書ける：7行（020-2・038-1・038-2・038-3・041-2・042-1・080-1。042-1・080-1 は「Uトリガー由来」の同じ欄の共有）
- 新しい部品が要る：6行（019-1・023-1・066-2・X05-4・040-2・069-2。040-2・069-2 は白 BS25-033-2 と同じ「Uトリガーで置かれたカードのコスト増減」の共有部品）

## 計画の「足りない部品」が解消した所

- 022-2：`reviveOnDestroy` の `when{byBattle}`＋`revived{toHand}`＋`optional` で書ける（BS06-082-e2・P13-16-e1）
- 024-2・037-3：subjectFilter の `nameContains`＋`kinds` で書ける（BS19-X03-e3・SD26-007-e2）
- 066-1：`inBattle` の絞り込みは既存（BS21-069-e1）
- X05-3：`countCounter ownSpirits{family, kinds}` は既存（BS24-038-e1・BS24-084-e1）
- 061-2：`fromLowerLevelSelf` は既存（SD23-X01-e1）
