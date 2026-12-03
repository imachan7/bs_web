# BS25 白・青の見直し（2026-12-03）

- 対象は BS25_PLAN_white.md・BS25_PLAN_blue.md のうち、data/cards の BS25-d1・d2 に入っていないカード。Q&A は batspi Wiki 2026-12-03 取得の原文（qa_bs25.json）と照らした。**読みと食い違った行は無かった**（Q&A の原文の引用は根拠の欄に足した）
- B の判定は表記のまとまり（bs25_groups.md）の【新】の文ごと。手本の効果 id は python3 で data/cards の effects を出して確認したものだけを書く。BS25_UNITS.md の §1（部品の表）・§5・§6 の判断を優先し、食い違う所はその旨を書いた
- 045・047・049・051・070・082・CP14-X06・CP14-X08 は bs25_groups.md に【新】【同型】の文が無い（046 はほかのカードの候補としてのみ出る）。B の対象外

## 判定の表

| 節 | 効果文（短く） | 判定 | 器・手本の効果 id・足す欄 | 理由 |
| :-- | :-- | :-- | :-- | :-- |
| 033-1・067-1・X01-1 | 【超装甲】（相手の色の効果を受けない） | 欄の追加 | keyword `armor`（BS05-032-e1・BS11-032-e1）に「アルティメットの効果も防ぐ」欄1つ | 【重装甲】と「いつ・何をする」が同じ。防ぐ相手の種類にアルティメットを足す軸だけで書ける（UNITS U10 と同じ読み） |
| 027-2 | アルティメットがいるとき、かわりにBP+5000 | 欄の追加 | aura（EX020-e1）＋条件 `ownUltimateAtLeast`（BS24-010-e1）＋F18（opponentBurstNotSet）と AuraCondition `{not}`（UNITS D2 注記どおり） | 条件の部品は両方とも既存。「かわりに」は 027-1 と条件を割るだけで表せる |
| 030-1 | 白のアルティメットがBPを比べ破壊されたとき手札に戻し回復 | 欄の追加 | fieldEvent ownSpiritDestroyed（SJ13-22-e2・BS24-057-e1）の subjectFilter に `kinds:["ultimate"]`＋`color:"white"` の欄 | 出来事の器は既存。主語をアルティメットにできるかは UNITS 確かめること 3 と同じ |
| 030-2 | コアすべてをトラッシュに置くことでグラン・ウォーデンを回復 | 既存で書ける | pay removeCores（BS17-024-e2。count を `"all"` に。実績 BS01-041）＋refresh の filter（BS11-032-e2。family を nameContains に替える）＋activated flash | 「コアすべてを置くことで」も「回復の対象の絞り込み」も既存の軸 |
| 033-2 | Uトリガーで置かれた武装カードのコスト+1 | 新しい部品 | N3（UNITS どおり。logic/uTrigger.ts の判定コストへの加算） | 置かれた札は印刷コストで判定する（C3）。その値に割り込む継続効果が既存に無い |
| 033-3 | 相手のリフレッシュステップに自分も行う | 新しい部品 | N4（UNITS どおり。リフレッシュステップの本体を呼ぶ入口） | ほかのステップからステップの本体を呼ぶ器が無い |
| 059-3 | 相手のスピリットがいない間ブロックされない | 欄の追加 | unblockable（BS21-X05-e2）に条件「相手のスピリット0体」の欄（F16。`opponentSpiritCountAtLeast` の 0 版は BS22-076-e1 に軸がある） | unblockable の器・相手スピリット数の軸は両方既存。0体の条件を欄に足すだけ |
| 078-1 | 相手のバーストが無い間、手札のこのカードに軽減[青][青] | 欄の追加 | reductionGrant（BS03-066-e1）に F18（opponentBurstNotSet）と「このカード限定」の欄 | 軽減シンボルを与える器は既存。条件と対象の2欄 |
| 078-2 | 相手のネクサス1つをデッキの上に戻す | 既存で書ける | return `to:"deckTop"` `nexus:"only"`（BS13-055-e1）＋magic main | 同文の効果がそのままある。替える所なし |
| X01-2 | 青シンボル2つで、Lv3扱い＋ブロック時効果をアタック時にも | 欄の追加 | levelAs self treatAs 3（SD06-003-e1。condition を青シンボル2つに）＋attackTriggersAsBlockGrant（BS04-007-e1）の target に ownAll の欄＋rensa の if（BS19-006-e1） | 3つとも器は既存。target が self/anyAll しか無いので ownAll の欄が1つ要る |
| X06-2 | ヒットで、コストと同じ体数を残し他をデッキの下へ | 欄の追加 | return `to:"deckBottom"` に leaveCount＋countCounter `uTriggerHitCardCost`（F17。countCounter の軸は BS24-075-e2 に実績） | 「N体を残す」＝「残りを戻す」と読み替えれば既存の器に欄2つ（UNITS F17 どおり） |
| X06-3 | クリティカルヒットで3体を手札に戻す | 欄の追加 | uTrigger hitBonus pick cost（SD22-X01-e1）＋return `to:"hand"` count 3。X06-2 と同時に指定するため F17 と一緒に解決 | hitBonus の器は既存（SD22-X01-e1 で pick cost を検証）。Q19172 の同時指定は F17 の「残す体」を候補にすることで表す |
| X06-4 | 武装スピリットを疲労させることで相手のバースト1つを破棄 | 欄の追加 | pay exhaust（BS07-X28-e2）の cost に familyFilter の欄＋discard `from:"burst"` side opponent（BS22-083-e1） | バーストの破棄は既存（UNITS §1 どおり）。疲労させる対象の系統絞り込みの欄が1つ要る |
| 050-2 | オリハルコン・ゴレムのUトリガーヒットで造兵1枚回収 | 既存で書ける | fieldEvent ownUTriggerHit（SD26-010-e3。UNITS §1 どおり）＋moveCards trash→hand（SD27-005-e2） | eventTargetIsSelf を外し subjectFilter に名前を付ける必要はあるが、器・軸とも既存（名前の subjectFilter は BS24-057-e1 に軸がある） |
| 062-2 | 手札/トラッシュのネクサスカードを無償配置 | 欄の追加 | deployNexus（BS07-054-e1 from hand・BS03-100-e1 from trash）の from を複数（手札とトラッシュの両方）にする欄 | どちらの元も実績がある。from を配列にする欄1つ |
| 063-2 | 招雷でスピリットが召喚されたら手札から無償召喚 | 欄の追加 | freeSummonFromHandOnOwnUltimateSummoned（SD28-X02-e1）の誘発を「自分のスピリットの招雷での召喚」にする欄（N5 の由来軸） | 器は既存。誘因と由来の欄（UNITS N5 の一部） |
| 071-1 | アタックしている【粉砕】持ちをBP+2000 | 既存で書ける | aura filter `attackingOnly`（BS01-116-e2）＋filter keyword・kinds（SD22-007-e1） | filter の軸は3つとも既存の aura に実績がある。UNITS F15 は不要の可能性 |
| 071-2 | 相手のライフが減ったときデッキ3枚破棄 | 既存で書ける | fieldEvent opponentLifeDamaged（X020-e2・BS16-042-e2）＋discard from deck opponent（BS22-048-e1） | 出来事も破棄も既存。Q22597 の「1回のアタックで3枚だけ」はライフ減の出来事1回につき1回で表せる |
| 083-1 | 相手の手札1枚を見て、そのコスト以下の体を破壊 | 新しい部品 | N11（UNITS どおり。見たカードのコストを後続に渡すカウンタ）。「見る」アクションも既存に無い（BS13-044 は手札すべて、BS03-084 は見ないで破棄） | `last` のコスト参照（BS11-032-e2）と destroy は既存だが、相手の手札1枚を見て戻す入口が無い |
| X02-1 | トラッシュの【招雷】持ちスピリットカードすべてを手札に | 既存で書ける | moveCards trash→hand count all（PX05-e1）＋pick keyword（BS13-015-e2） | 「すべて」と「キーワード絞り込み」の両方に実績。keyword を shorai に替えるだけ |
| X02-2 | 招雷でスピリットが召喚されたら回復 | 欄の追加 | fieldEvent ownSpiritSummoned＋refresh self（BS11-X03-e2）に誘因の由来「招雷」の欄（N5 の由来軸） | 器は BS11-X03-e2 と同形。由来の欄だけ |
| X08-4 | クリティカルヒットで、6枚以上破棄のたびライフ1 | 欄の追加 | uTrigger hitBonus pick cost（SD22-X01-e1）の actions に「ターン継続の誘発を付与」欄＋中身は opponentDeckMilled（BS24-095-e1）＋minEventCount（P061-e2）＋lifeCrush | 中身の3部品はすべて既存。hitBonus の actions でターン継続の誘発を付けられるかだけが問題（UNITS §1 は既存 hitBonus とする。下の確かめること 1） |

## 要約

- 既存で書ける：6件（030-2・078-2・050-2・071-1・071-2・X02-1）
- 既存の器に欄を足せば書ける：13件（超装甲3節を1件として数えて 033-1・067-1・X01-1・027-2・030-1・059-3・078-1・X01-2・X06-2・X06-3・X06-4・062-2・063-2・X02-2・X08-4）
- 新しい部品が要る：3件（033-2＝N3・033-3＝N4・083-1＝N11。いずれも UNITS §1 の N 番号と同じ）

## 確かめること

1. X08-4: hitBonus の actions に「このターンの間」の誘発（fieldEvent）を付けられるか。付けられなければ UNITS §1 の「既存 hitBonus」に対して、付与の欄が1つ要る
2. 050-2: ownUTriggerHit の eventTargetIsSelf を外して subjectFilter に名前（オリハルコン・ゴレム）を付けられるか（SD26-010-e3 は eventTargetIsSelf:true だけの実績）
3. 030-1: fieldEvent ownSpiritDestroyed の subjectFilter に `kinds:["ultimate"]` が書けるか（UNITS 確かめること 3 と同じ。grep では UltimateDestroyed という出来事は data/cards に無い）
4. 071-1: UNITS F15（bpBuffAll に attacking・keywordFilter）は、aura の filter に `attackingOnly`（BS01-116-e2）と keyword（SD22-007-e1）が既にあるので不要ではないか
5. X01-2: attackTriggersAsBlockGrant の target に ownAll（自分のスピリットすべて）が書けるか。既存の実績は self（BS14-066-e3）と anyAll（BS04-007-e1）だけ
