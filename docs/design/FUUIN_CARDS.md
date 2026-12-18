# 十二神皇編【封印】・【アクセル】再仕分け表（実159枚）

対象：`data/staging/BS35.json`〜`BS39.json`・`BSC28.json`・`BSC29.json`・`LM16.json` のうち、
1. 効果文に「封印」を含むカード全 **114枚**（BS35: 17、BS36: 15、BS37: 10、BS38: 32、BS39: 38、BSC28: 0、BSC29: 1、LM16: 1）
2. `docs/design/ACCEL_CARDS.md` で「段1待ち」（6枚）・「段4待ち／不明」（45枚）だった【アクセル】関連 **51枚**（うち6枚は1と重複：`BS37-059`・`BS37-X05`・`BS38-RV002`・`BS38-XX02`・`BS39-039`・`BS39-065`。非重複 **45枚**）

※ すべての「今書ける」は `server/src/type.ts`・`server/src/types/*.ts`・`shared/cost.ts`・`server/src/logic/eventCards.ts` の実型・実装を grep で確認済み。§1.5（`moveSoulCore to:"life"`・`SoulCoreZoneCond`・`ownKeywordActivated "fuuin"`）、§2.4（`hasAccel`・`ownTegamotoCards`・`moveCards from:"tegamoto"`・`summon onlyFrom:"tegamoto"`・`ownKeywordActivated "accel"`）、§3.2（左右合体）を前提とする。

---

## 1. 【封印】関連カード一覧（114枚）

| cardId | 名前 | 種類 | 節の中身を短く | ほかの節が使うもの | 分類 |
| --- | --- | --- | --- | --- | --- |
| BS35-001 | ツノマウス | spirit | 【封印時】Lv1-2ア時：自身BP+15000 | なし | 今書ける（`triggered`, `condition.soulCoreIn`, `timedEffect`, `bp`） |
| BS35-005 | 甲の使徒レーディア | spirit | 【封印中】Lv1-2：神皇/十冠自スピは相手効果破壊時に疲労残 | 召喚時：トラッシュのスピ/ブレ1回収 | 足りない部品（`reviveOnDestroy` の `soulCoreIn` 条件：現在 `condition` 欄が無い） |
| BS35-011 | 戊の戦馬サラブレード | spirit | 【封印時】Lv2ア時：相手ライフ減少時回復 | 召喚時：BP合計20000まで相手スピ/アル破壊 | 今書ける（`triggered`, `destroy` `budget` / `fieldEvent` `opponentLifeDamaged` `duringSelfAttack` `condition.soulCoreIn`, `refresh`） |
| BS35-029 | 乙騎士エウロス・ファルコン | spirit | Lv2：コスト2以下相手スピ回復不可＋《封印時》ブロック不可 | ア時：ボイド1→自身で相手スピ1疲労 | 今書ける（`triggered`, `pay`, `placeCores`, `exhaust` / `constraintGrant` `cantRefresh`・`cantBlock` `condition.soulCoreIn`） |
| BS35-031 | 辛騎士ヴァン・イーグル | spirit | 【封印時】Lv1-2：爪鳥自スピのアタック中相手バースト不可 | ア/ブ時：バトル終了時ターン1回復／Lv2ア/ブ時：相手スピ1疲労 | 今書ける（`globalConstraint` `battleLockWhileBattling` `ownBattler` `condition.soulCoreIn` / `triggered`, `atBattleEnd`, `refresh`, `exhaust`） |
| BS35-033 | 大鳥樹エンシェント・モア | spirit | 【封印時】Fl『お互いのアタックステップ』：手札から無償召喚 | なし | 足りない部品（`flashSummonFromHand` の無償召喚：`free` が無く通常コスト支払い固定） |
| BS35-036 | 乙機兵メェーシア | spirit | 【封印時】Lv2-3：自身BP+6000 | 相手ア開始：相手スピ1指定し最初に強制アタック／Lv2-3：疲労ブロック可 | 今書ける（`step`, `timedEffect` `mustAttack` `duration:"firstAttack"` / `constraint` `canBlockWhileRested` / `aura` `bp` `condition.soulCoreIn`） |
| BS35-039 | 己械人アイベリクセン -機獣モード- | spirit | 【封印時】Lv1-2：白シンボル+1 | 召喚時：相手スピ1バウンス／Lv2相手破壊時：手札/トラッシュの[アイベリクセン]召喚 | 足りない部品（`symbolAddGrant` の `soulCoreIn` 条件：`condition` に `soulCoreIn` が無い） |
| BS35-073 | No.7 グッドラックアイランド | nexus | 【封印時】Lv2自ア：相手ライフ減少時コアはリザーブでなくボイド | 自ア：皇獣自スピBP+3000 | 足りない部品（継続の相手ライフ減少コアのボイド送り：`lifeDamageCoresTo` はアタック限定かつ `timedEffect` 専用で効果減少と常駐に非対応） |
| BS35-077 | No.33 ヒルマウンテン | nexus | 【封印時】Lv2自ア：爪鳥がBP比べ相手スピのみ破壊時ライフ1減 | 爪鳥以外のコスト4以下召喚は疲労召喚 | 今書ける（`globalConstraint` `summonExhausted` / `fieldEvent` `ownSpiritBattleWon` `condition.soulCoreIn`, `lifeCrush`） |
| BS35-079 | No.44 ビッグミニット | nexus | 【封印時】Lv2：自合体スピすべてに【超装甲：白】付与 | 相手スピ/アル手札戻し時ボイド1→自スピ | 足りない部品（`keywordGrant` の `soulCoreIn` 条件：`condition` が `selfHasSoulCore` のみ） |
| BS35-091 | パワーオブウィンド | magic | Fl：自スピ全BP+3000／《封印時》かわりにBP+10000 | なし | 今書ける（`magic`, `if` `soulCoreIn`, `timedEffect`, `bp`） |
| BS35-093 | ゲイルロードフィニッシュ | magic | Fl：相手スピ/アル2疲労＋《封印中》疲労相手スピ/アル全バウンス | なし | 今書ける（`magic`, `sequence`, `exhaust`, `if` `soulCoreIn`, `return`） |
| BS35-096 | ドリームスラッシュ | magic | Fl：相手スピ/アル1バウンス＋《封印時》自スピ1回復 | なし | 今書ける（`magic`, `sequence`, `return`, `if` `soulCoreIn`, `refresh`） |
| BS35-X03 | 酉の十二神皇ゲイル・フェニックス | spirit | 【封印】ア時／【封印中】【飛翔】ア時：バトル終了時1コスト回復（疲労ブロック可） | Lv2ア時：神皇/十冠自スピ1体につきBP+5000 | 足りない部品（`【飛翔】`：疲労ブロック許可付きのバトル終了時1コスト回復キーワードが無い） |
| BS35-X04 | 未の十二神皇グロリアス・シープ | spirit | 【封印】ア時／【封印時】相手ア完全耐性／【封印時】Lv2-3ア時神皇/十冠1体アンブロッカブル | 相手ア：相手による自ライフ減少時デッキ上6枚破棄でライフ減らない | 足りない部品（相手によるライフ減少のデッキ6枚破棄置換：`lifeDamageMillGuard` はアタック限定・1枚条件判定専用で効果減少と固定6枚破棄を書けない） |
| BS35-XX01 | 緑の起源龍ヴィリジオラス | spirit | 【封印時】Lv2-3ア/ブ時：相手1疲労（ゲーム中回復不可）／【封印時】Lv3完全耐性 | 召喚時：相手スピ/アル3疲労（ゲーム中回復不可） | 足りない部品（`exhaust` のゲーム中回復不可：`noRefreshUntilOwnEndSteps` にゲーム終了までの持続が無い） |
| BS36-003 | 壬馬トラケナー | spirit | Lv2-3ア時：1ドロー＋《封印時》さらに1ドロー | 神皇/十冠自スピは相手効果で手札/デッキに戻らない | 今書ける（`immunityGrant` `bounce` `toDeck` / `triggered`, `sequence`, `draw`, `if` `soulCoreIn`） |
| BS36-015 | 死神壬龍ジェット・ザ・リッパー | spirit | 【封印時】Lv2-3：死竜自スピの効果で相手スピ消滅/破壊時ライフ1減 | ア時：コア2以下相手スピ1破壊で1ドロー | 今書ける（`triggered`, `pay`, `destroy`, `draw` / `fieldEvent` `opponentSpiritDestroyed`・`opponentSpiritVanished` `destroyedByOwnEffect` `condition.soulCoreIn`, `lifeCrush`） |
| BS36-022 | 乙騎士ペリガード | spirit | Lv2-3ア時：ボイド1→自身＋《封印時》相手スピ1疲労 | 神皇/十冠自スピのコアは相手によって2個以下にならない | 今書ける（`globalConstraint` `coreFloorByCost` `floor:3` `ownOnly` `byOpponentOnly` / `triggered`, `sequence`, `placeCores`, `if` `soulCoreIn`, `exhaust`） |
| BS36-036 | 乙機獣ドリラスモス | spirit | 相手ア：疲労ブロック可＋《封印時》BP比べ相手スピのみ破壊時ライフ1減 | Lv2-3相手ア開始：相手スピ好きなだけ指定し強制アタック | 今書ける（`constraint` `canBlockWhileRested` / `fieldEvent` `ownSpiritBattleWon` `selfOnly` `condition.soulCoreIn`, `lifeCrush` / `step`, `timedEffect` `mustAttack`） |
| BS36-052 | 癸の爆獣バビレーサー | spirit | 【封印時】Lv2自ア：神皇/十冠アタック中相手バースト発動コスト支払い | 爆蒼ア/ブ時相手デッキ2破棄 | 足りない部品（`globalConstraint` `burstActivationCost` の自アタッカー系統限定：`whileOwnAttackerFamily` が無い） |
| BS36-056 | 癸の爆獣グリズクラッシュ | spirit | 【封印中】Lv2-3ア時：相手デッキ7破棄、マジック破棄で最高コスト相手スピ1破壊 | 手札：自分の効果で破棄されるとき置換で無償召喚 | 足りない部品（自分の効果で手札から破棄されるときの置換無償召喚：`freeSummonFromHandOnDiscardedByOpponent` は相手限定） |
| BS36-067 | No.16 リッチマウンテン | nexus | 【封印時】Lv2：神皇/十冠が相手効果破壊時、手札1破棄で疲労残 | 死竜が相手によって消滅/破壊時1ドロー | 足りない部品（`reviveOnDestroy` の `soulCoreIn` 条件と手札破棄コスト） |
| BS36-071 | No.47 オフィングロープ | nexus | 【封印時】Lv2自ア：爆蒼自スピアタック中相手マジック使用不可 | 相手ア：相手非合体スピはリザーブ1トラッシュ払いでアタック | 今書ける（`globalConstraint` `attackRequiresCoreToll` / `globalConstraint` `battleLockWhileBattling` `lock:"magic"` `ownBattler` `condition.soulCoreIn`） |
| BS36-072 | フレイムバリケード | magic | Fl：BP3000以下相手スピ全破壊＋《封印時》バトル中神皇/十冠1体BP比べ不破壊 | なし | 今書ける（`magic`, `sequence`, `destroy`, `if` `soulCoreIn`, `timedEffect`, `battleIndestructible`） |
| BS36-073 | ポイズンブレス | magic | Fl：コア1相手スピのアタックでライフ減らない＋《封印時》相手スピ全コア1になるようリザーブへ | なし | 今書ける（`magic`, `sequence`, `timedEffect`, `playerRule`, `lifeGuard`, `if` `soulCoreIn`, `removeCores` `downTo:1`） |
| BS36-077 | ワイルドクラッシュ | magic | Fl：相手合体ブレイヴ1破壊＋《封印時》このターン爆蒼ブロック時相手デッキ3破棄 | なし | 今書ける（`magic`, `sequence`, `destroyBrave`, `if` `soulCoreIn`, `timedEffect` `grantEntry` `fieldEvent` `ownSpiritBlocked`, `discard`） |
| BS36-X02 | 辰の十二神皇ウロヴォリアス | spirit | 【封印】召喚時／【封印中】【呪縛】相手各ステップ開始時相手コア1トラッシュ | 自ターン：神皇/十冠相手消滅/破壊時1体につき相手ライフ1ボイド | 足りない部品（`【呪縛】`：相手の全ステップ開始時に誘発するキーワード器が無い） |
| BS36-X06 | 亥の十二神皇カラミティ・ボア | spirit | 【封印】ア時／【封印時】【突進】最低コスト指定アタック＋破壊時次へ連鎖ブロック | Lv2自ア：神皇/十冠をブロックしたスピ消滅/破壊時相手デッキ8破棄 | 足りない部品（`【突進】`：破壊後に次の最低コスト相手スピリットを強制ブロックさせる連鎖バトル器が無い） |
| BS36-XX01 | 白の起源龍メトロポリスタ | spirit | 【封印時】Lv2-3：自アタックステップ終了後リフレッシュステップ／【封印時】Lv3完全耐性 | 相手ターン：ターン1デッキ3破棄で相手マジックかバースト無効 | 足りない部品（`extraStepAfterAttackStep` の `soulCoreIn` 条件／`magicNegate` のバースト発揮無効化） |
| BS36-XX02 | 青の起源龍パンゲア | spirit | 【封印時】Lv3：完全耐性 | 自ネク全相手効果耐性／Lv2-3お互いア：コア1以上自ネクをコスト6十冠BP20000バニラ扱い | 足りない部品（自ネクサスすべてへの相手効果耐性付与：`immunityGrant`・`constraintGrant` の対象にネクサスが無い） |
| BS37-003 | 甲獣キャノン・ピューマ | spirit | 【封印時】Lv2-3自ア：自分の【砲撃】オープン枚数を3枚にする | 白扱い／ア/ブ時1ドロー | 足りない部品（`【砲撃】`と【砲撃】オープン枚数変更） |
| BS37-025 | 蜂人ハラアカ・B | spirit | 【封印時】Lv1-2：自身BP+5000 | 【神速】 | 今書ける（`keyword` `soku` / `aura` `bp` `condition.soulCoreIn`） |
| BS37-031 | 辛騎士アカオナイト | spirit | 【神速】＋《封印時》その後手札の「ゲイル・フェニックス」1無償召喚 | なし | 今書ける（`keyword` `soku` `action` `if` `soulCoreIn`, `summon`） |
| BS37-034 | 癸鳥ワタリアルバ | spirit | 召喚時：ボイド3→自身＋《封印時》さらにボイド2→自身 | なし | 今書ける（`triggered`, `sequence`, `placeCores`, `if` `soulCoreIn`） |
| BS37-037 | エピガーウルス | spirit | 【封印時】Lv2：【超装甲：紫/青】 | 自メイン：赤シンボル+1 | 足りない部品（`keyword` の `soulCoreIn` 条件：`condition` が `selfHasSoulCore` のみ） |
| BS37-059 | 甲の猿王スグリーヴァ（重複） | spirit | 【封印時】Lv2-3ア時：ターン1ボイド1→ライフで回復 | Fl【アクセル3(黄1青1)】：ターン中想獣/闘神に相手破壊時回復残付与 | 足りない部品（`TimedContent` に期間つき破壊時残存 `reviveOnDestroy` が無い。封印節自体は今書ける） |
| BS37-X01 | 寅の十二神皇リボル・ティーガ | spirit | 【封印】ア時／【封印中】【砲撃】／【封印中】Lv2-3：【砲撃】でライフ減らないと自赤スピ全BP+10000 | なし | 足りない部品（`【砲撃】`と【砲撃】不発時の誘発） |
| BS37-X05 | 申の十二神皇ハヌマーリン（重複） | spirit | 【封印】召喚時／【封印中】Lv3自ア：神皇/十冠アタック中相手Lv1-2ブロック不可 | お互いア：手札【アクセル】無償使用→手元置かず無償召喚可 | 足りない部品（手札【アクセル】の無償使用＋手元置き置換の無償召喚） |
| BS37-XX01 | 赤の起源龍アマテラス | spirit | 【封印時】Lv3：完全耐性 | 召喚時：本来のコストを支払って召喚したとき自身以外のスピ/アル全破壊 | 足りない部品（`triggered` `onSummon` の「本来のコストを支払って召喚したとき」判定） |
| BS37-XX02 | 紫の起源龍イシュ・バラム | spirit | 【封印時】Lv3：完全耐性 | 自ア開始：コスト合計6までトラッシュ紫スピ/ブレ無償召喚（召喚時発揮しない） | 今書ける（`step`, `moveCards` `from:"trash"` `dest:"summon"` `costBudget:6` `noSummonEffects` / `constraint` `immuneToEffects` `condition.soulCoreIn`） |
| BS38-017 | タンホト | spirit | 【封印時】Lv1-3：BP+3000し系統「十冠」を得る | 【神速】 | 足りない部品（`familyGrant` の `soulCoreIn` 条件） |
| BS38-028 | 丁戦機ゲンドゥル | spirit | 【封印時】Lv2：神皇/十冠自スピ全BP+5000 | 【超装甲：紫/黄】 | 今書ける（`keyword` `choSoko` / `aura` `bp` `condition.soulCoreIn`） |
| BS38-029 | 乙の獣戦艦ヤク・ド・ウォール | spirit | 【封印時】Lv2-3：自身BP+10000 | 召喚時：コスト合計10まで相手スピ/アルバウンス | 今書ける（`triggered`, `return` `budget` / `aura` `bp` `condition.soulCoreIn`） |
| BS38-033 | ピットペンタン | spirit | お互いア：コスト2自スピ破壊時1ドロー／《封印時》かわりにコスト2/3 | なし | 今書ける（`fieldEvent` `ownSpiritDestroyed` 2本を `soulCoreIn` の有/無で分岐, `draw`） |
| BS38-034 | ツナワタリーマウス | spirit | 【封印時】Lv3：コスト2自スピすべてに系統「十冠」付与 | コスト2自スピ1体につきBP+2000 | 足りない部品（`familyGrant` の `soulCoreIn` 条件） |
| BS38-036 | 丙の道化トラペイズマウス | spirit | 手札/トラッシュ：自分が《封印》したとき無償召喚 | 相手消滅/破壊時：手札/トラッシュの同名以外漂精スピ2まで無償召喚 | 今書ける（`freeSummonFromHand` `ownKeywordActivated` `fuuin` `zones:["hand","trash"]` / `triggered`, `summon`） |
| BS38-039 | 壬の道化ジャグリンガリアン | spirit | 《封印時》自身/カードをコスト2扱い／《封印》したとき相手スピ/アル1バウンス | Lv2-3自ア：漂精がコスト4以上相手とBP比べ時ブロックされなかった扱い | 足りない部品（`costMod`/`costDelta` の `soulCoreIn` 条件、`treatAsUnblocked` の「コスト4以上ブロッカー」条件） |
| BS38-043 | 辛の爆獣カルネージ・レッドボア | spirit | 【封印時】Lv2：爆蒼自スピ全BP+10000（重複不可） | 神皇/十冠青スピ効果で相手アルティメットも対象可 | 今書ける（`targetKindsGrant` `sourceFilter` / `aura` `bp` `uniqueByName` `condition.soulCoreIn`） |
| BS38-046 | 丁の爆獣ドリルサイクラッシャー | spirit | 【封印時】Lv2-3自ア：爆蒼自スピ/アルのシンボルを青2つに固定 | ア時：最低コスト相手スピ/アル1破壊→コスト1につき相手デッキ1破棄 | 足りない部品（`symbolFix` の `soulCoreIn` 条件・アルティメット対象） |
| BS38-062 | No.9 ホースチェスナットツリー | nexus | 【封印時】Lv2自ア：相手バースト発動不可 | お互いア：自スピ手札戻り時相手スピ/アル1疲労 | 今書ける（`fieldEvent` `ownSpiritReturnedToHand`, `exhaust` / `globalConstraint` `noBurstActivation` `condition.soulCoreIn`） |
| BS38-064 | No.39 ハイウィズダム | nexus | 自メイン：自分が《封印》したときライフ5以下ならボイド1→ライフ | Lv2：自合体スピすべてコスト2扱い | 足りない部品（`costDelta` の合体スピリット限定：`uncombinedOnly` のみで `combinedOnly` が無い） |
| BS38-074 | マジシャンズポーション | magic | Fl：相手スピ/アル1BP-2000＋《封印時》神皇/十冠自スピ1回復 | トラッシュにあるこのカードは一切の効果を受けない | 足りない部品（トラッシュにある単体カードの「一切の効果を受けない」耐性） |
| BS38-075 | ドラフティングコール | magic | 《封印時》手札のこのカードをコスト3扱い | Fl：トラッシュ漂精1無償召喚（召喚時なし）、コスト2/3なら相手1バウンス | 足りない部品（`costMod` `mode:"set"` の `soulCoreIn` 条件） |
| BS38-RV002 | 十字星竜サザンクロス・ドラゴン（重複） | spirit | 【封印時】Lv3：赤シンボル+1 | Fl【アクセル5(3)】：BP10000以下スピ/15000以下アル1破壊 | 足りない部品（`symbolAddGrant` の `soulCoreIn` 条件） |
| BS38-RV006 | 戦車皇ディルガン | spirit | 【封印時】Lv2-3相手ア開始：最もコアの置かれている相手スピ/アル1破壊可 | 相手効果で疲労しない | 足りない部品（`TargetFilter`/`destroy` の「最もコアの置かれている相手」絞り込み） |
| BS38-RV011 | イグア・バギー | spirit | 《封印時》自身/カードは系統「十冠」を得る | 赤扱い | 足りない部品（`familyGrant` の `soulCoreIn` 条件＋手札/トラッシュ等のカード状態での系統付与） |
| BS38-RV015 | 空母鯨ホーゲール | spirit | Sバースト：デッキ上3オープン十冠コスト6以下全無償召喚＋《封印時》召喚体数ぶんボイド→自スピ | バースト後に自身召喚 | 今書ける（`burst`, `sequence`, `revealOpen`, `moveCards`, `if` `soulCoreIn`, `placeCores` `countCounter:"lastMoved"`, `summon`） |
| BS38-RV018 | 天星馬ペガシーダ | spirit | Lv2相手破壊時：3ドロー＋《封印時》疲労残可 | Lv1-2相手破壊時：手札/トラッシュ神皇1無償召喚 | 今書ける（`triggered` `onDestroy`, `summon` / `triggered` `onDestroy`, `sequence`, `draw`, `if` `soulCoreIn`, `remainOnFieldSelf`） |
| BS38-RV027 | 戴冠する活火山 | nexus | 【星座封印】配置時／【封印時】Lv2自ア：光導/星魂自スピ全BP+5000 | なし | 今書ける（`triggered` `onDeploy`, `moveSoulCore` `to:"life"` / `aura` `bp` `condition.soulCoreIn`） |
| BS38-RV029 | 六分儀天文台 | nexus | 【星座封印】配置時／【封印時】Lv2：光導/星魂自スピ召喚時疲労相手アル1破壊 | なし | 今書ける（`triggered` `onDeploy`, `moveSoulCore` `to:"life"` / `fieldEvent` `ownSpiritSummoned` `condition.soulCoreIn`, `destroy`） |
| BS38-RV030 | 八分儀の祠 | nexus | 【星座封印】配置時／【封印時】Lv2自エンド：光導/星魂自スピ全回復 | なし | 今書ける（`triggered` `onDeploy`, `moveSoulCore` `to:"life"` / `step` `condition.soulCoreIn`, `refresh`） |
| BS38-RV031 | 白き楯の長城 | nexus | 【星座封印】配置時／【封印時】Lv2 Fl相手ア：自ライフ1トラッシュでバトル終了（自バースト不可） | なし | 今書ける（`triggered` `onDeploy`, `moveSoulCore` `to:"life"` / `activated` `condition.soulCoreIn`, `pay`, `placeCores` `noOwnBurst`, `endBattle`） |
| BS38-RV032 | 時刻む花時計 | nexus | 【星座封印】配置時／【封印時】Lv2自ア：異魔神ブレイヴ合体自スピはコスト7以下からブロックされない | なし | 今書ける（`triggered` `onDeploy`, `moveSoulCore` `to:"life"` / `constraintGrant` `unblockableBy` `filter.braveFamily:"異魔神"` `condition.soulCoreIn` ※系統参照のみ） |
| BS38-RV035 | 未完成の古代戦艦：船尾 | nexus | 【星座封印】配置時／Lv2：召喚時封じ＋《封印時》破壊されたスピの効果封じ | なし | 足りない部品（`triggerSuppression` の `soulCoreIn` 条件） |
| BS38-RV036 | サザンクロスフレイム | magic | Fl：BP10000以下スピ/15000以下アル1破壊＋《封印時》さらにBP20000以下スピ/30000以下アル1破壊 | なし | 今書ける（`magic`, `sequence`, `destroy`, `if` `soulCoreIn`） |
| BS38-RV038 | デルタバリア | magic | Fl：相手効果とコスト4以上アタックでライフ0にならない＋《封印中》相手アならバトル終了時ボイド1→ライフ | トラッシュにあるこのカードは一切の効果を受けない | 足りない部品（トラッシュにある単体カードの「一切の効果を受けない」耐性） |
| BS38-RV040 | マーキュリーゴブレット | magic | Fl：最低コスト相手スピ/アル1破壊／《封印時》かわりに最高コスト | なし | 今書ける（`magic`, `if` `soulCoreIn`, `destroy` `highestCost`・`lowestCost`） |
| BS38-RVX02 | 魔羯邪神シュタイン・ボルグ | spirit | Lv2-3自ア：神皇アタック時相手コア1トラッシュ＋《封印中》SC以外はボイド | 召喚/破壊時：神皇/十冠1体につきトラッシュ紫カード1回収 | 足りない部品（`removeCores` の「ソウルコア以外のコアだけボイドへ振り替える」指定） |
| BS38-RVX04 | 獅機龍神ストライクヴルム・レオ | spirit | 【封印中】Lv3：神皇/十冠自スピ全に白シンボル+1 | 【超装甲：紫/緑/白/黄】／他神皇/十冠疲労時回復 | 足りない部品（`symbolAddGrant` の `soulCoreIn` 条件） |
| BS38-X04 | 丑の十二神皇アバランシュ・バイソン | spirit | 【バースト封印】：ライフ3以下無償召喚→自スピSCをライフへ／【封印時】【要塞】相手ターン回復状態の神皇/十冠完全耐性 | 召喚時：相手スピ/アル1デッキ下 | 今書ける（`burst`, `sequence`, `summon`, `moveSoulCore` `to:"life"` / `triggered`, `return` / `constraintGrant` `immuneToEffects` `filter.refreshed:true` `condition.soulCoreIn`） |
| BS38-X05 | 子の十二神皇マウチュー | spirit | 【封印】召喚時／【封印中】Lv2-3お互いア：神皇/十冠相手効果破壊時同状態残 | 合体条件無視 | 足りない部品（`reviveOnDestroy` の `soulCoreIn` 条件） |
| BS38-XX02 | 黄の起源龍デルフィニュート（重複） | spirit | 【封印中】Lv3：完全耐性 | 召喚時：手札スピ/マジ3まで手元＆ドロー→それらの【アクセル】全無償発揮可 | 足りない部品（オープンして手元に置いたカードの【アクセル】をまとめて無償発揮する器） |
| BS39-001 | レーシングオコジョー | spirit | Lv2：自分が《封印》したときターン中神皇自スピ1に赤シンボル+1 | 自メイン：白シンボル+1 | 今書ける（`symbolAddGrant` / `fieldEvent` `ownKeywordActivated` `fuuin`, `timedEffect`, `symbolAdd`） |
| BS39-010 | ティアスネーク | spirit | Lv2：自分が《封印》したときターン中神皇自スピ1をBP+10000 | 緑扱い | 今書ける（`colorAs` / `fieldEvent` `ownKeywordActivated` `fuuin`, `timedEffect`, `bp`） |
| BS39-012 | 乙巳の司祭アプス | spirit | 【封印時】Lv2-3破壊時：自リザーブ1→自ライフ | 召喚時：お互い手札1同時破棄、相手の方が低コストならコア2以下相手スピ/アル1破壊 | 足りない部品（お互い手札1枚同時破棄＋破棄カード同士のコスト比較分岐） |
| BS39-016 | ウロヴォリアス・リバース | spirit | 【封印時】Lv2-3自ア：「十二神皇」自スピ相手破壊時相手コア1ボイド | 召喚/破壊時：相手コア3を相手がトラッシュへ | 今書ける（`triggered`, `removeCores` `chooser:"owner"` / `fieldEvent` `ownSpiritDestroyed` `condition.soulCoreIn`, `removeCores` `to:"void"`） |
| BS39-019 | 弾丸跳獣アークティックヘア | spirit | 【封印時】Lv2ア時：アタックで相手ライフ減少時ライフ1減 | 【神速】／召喚時：ボイド1→リザーブ | 今書ける（`keyword` `soku` / `triggered`, `placeCores` / `fieldEvent` `opponentLifeDamaged` `duringSelfAttack` `condition.soulCoreIn`, `lifeCrush`） |
| BS39-020 | 乙騎士ルースターナイト | spirit | 召喚時：ボイド1→自身＋《封印時》さらにボイド1→自身 | 【合体時】Lv2：BP+5000 | 今書ける（`triggered`, `sequence`, `placeCores`, `if` `soulCoreIn` / `aura` `bp` `whileCombined`） |
| BS39-031 | 新星己獣エアロ・シープ | spirit | 【封印時】Lv2-3相手ア：自デッキ破棄時、破棄スピリット2枚につき相手スピ/アル1バウンス | [グロリアス・シープ]の効果でデッキ破棄時無償召喚／召喚・ア時相手スピ1バウンス | 足りない部品（特定カード名の自分の効果でデッキ破棄されたときの無償召喚／`fieldEvent` 自デッキ破棄時の破棄スピリット枚数カウンタ） |
| BS39-032 | 癸の獣戦艦キングオックス5世 | spirit | Lv2-3自ア：シンボル2以上自スピは相手アルからアンブロ＋《封印時》相手スピからもアンブロ | 自ア：神皇/十冠はターン最初のアタック時疲労せずアタック可 | 足りない部品（ターンの最初のアタック時に通常アタックで疲労しない制約：`noExhaust` は指定アタック専用） |
| BS39-033 | マインドラ＆ディヴィク | spirit | 【封印時】Lv2：「猿」「申」自スピは相手効果で手札/デッキに戻らない | 青扱い | 足りない部品（`immunityGrant` の `soulCoreIn` 条件） |
| BS39-034 | ロボロフ | spirit | 【封印時】Lv1-2召喚/ア時：自ライフのSCと自身コア1入替で1ドロー | なし | 足りない部品（自分のライフのソウルコアとスピリットのコア1個を入れ替えるアクション） |
| BS39-039 | 庚の猿王ヴァーリン（重複） | spirit | 【封印時】Lv2-3自ア：自分の【アクセル】発揮後、ターン中黄シンボル+1 | Fl【アクセル4(3)】：手元スピ1回収、黄なら相手スピ1バウンス | 今書ける（`handActivated`, `moveCards` `from:"tegamoto"`, `if` `last`, `return`, `redirectUsedMagic` / `fieldEvent` `ownKeywordActivated` `accel` `condition.soulCoreIn`, `timedEffect`, `symbolAdd`） |
| BS39-047 | 庚戌将ドーベルドッグ | spirit | 【封印時】Lv2-3自ア：神皇/十冠アタック中相手は手札のマジック使用不可 | Sバースト：相手合体ブレコスト0扱いでコスト6以下相手スピ/アル全破壊→召喚 | 足りない部品（`globalConstraint` `battleLockWhileBattling` `lock:"magic"` の手札限定：手元のマジックと区別できない） |
| BS39-064 | No.14 ゴッドアップルリバー | nexus | デッキ破棄不可＋《封印時》自身は相手効果で破壊されない | 【増食】オープン時無償配置／Lv2：自黄スピ破壊時1ドロー | 足りない部品（`【増食】`でオープンされたときの無償配置） |
| BS39-065 | No.41 サポートセレブレーション（重複） | nexus | 【封印時】Lv2お互いア：【強奪】で相手スピも選べ【アクセル】無償発揮可 | 相手ア：相手合体スピアタック時1ドロー1破棄 | 足りない部品（`【強奪】`＋相手スピリットカードの【アクセル】無償発揮） |
| BS39-069 | ヘヴンズベンジェンス | magic | Fl：コスト5以下相手スピ/アル全コア1→リザーブ／《封印時》かわりに相手全 | なし | 今書ける（`magic`, `if` `soulCoreIn`, `removeCores` `all`） |
| BS39-074 | スイートシンフォニー | magic | Fl：バトル終了時ライフ2以下ならアタックステップ終了／《封印時》かわりに相手スピ1シンボル0固定＋同条件終了 | なし | 今書ける（`magic`, `if` `soulCoreIn`, `timedEffect` `symbolFix`, `endAttackStepAfterBattle` `cond`） |
| BS39-076 | ボアアップ | magic | Fl：ターン中神皇/十冠最高Lv扱い＋《封印時》ターン中爆蒼に【粉砕】付与 | なし | 今書ける（`magic`, `sequence`, `timedEffect` `levelAsMax`, `if` `soulCoreIn`, `timedEffect` `grantKeyword` `funsai`） |
| BS39-077 | グリードリジェクト | magic | Fl：コスト6以下相手スピ/アル1破壊＋《封印時》破壊したら相手手札1破棄 | 神皇青スピアタック中手札のこのカードをコスト4扱い | 足りない部品（`costMod` `mode:"set"` に「系統：神皇の青スピリットがアタックしている間」条件が無い） |
| BS39-RV001 | アクゥイラム | spirit | ア時：BP+5000＋《封印時》相手合体ブレイヴ1破壊 | Lv2-3ア時：相手スピ/アル1指定アタック可 | 今書ける（`triggered`, `sequence`, `timedEffect` `bp`, `if` `soulCoreIn`, `destroyBrave` / `triggered`, `directAttack`） |
| BS39-RV003 | 獅龍皇子レオグルス | spirit | 召喚時：BP7000以下相手スピ/アル1破壊（破壊で1ドロー）＋《封印時》上限+3000 | なし | 今書ける（`triggered`, `if` `soulCoreIn`, `destroy` `maxBp:10000`/`7000`, `if` `lastDestroyed`, `draw`） |
| BS39-RV006 | 蛇皇神帝アスクレピオーズ | spirit | 《封印中》セット中の自身は相手によって破棄されない | バースト：ライフ2以下で相手スピ/アル1のSC以外全ボイド→召喚／Lv2-3：神皇/妖蛇BP比べ破壊時回復残 | 足りない部品（`burst` の `《封印中》`セット中破棄耐性／`removeCores` の「ソウルコア以外のコアすべてをボイドへ」） |
| BS39-RV008 | 一番槍のシベルザ | spirit | 【封印時】Lv2ア時：自身BP+6000 | シンボル2以上アタックでライフ減らない／Lv2ア時：ターン初回回復 | 今書ける（`lifeGuard` / `triggered` `firstAttackOfTurn`, `refresh` / `triggered` `condition.soulCoreIn`, `timedEffect` `bp`） |
| BS39-RV014 | 麒麟星獣リーン | spirit | 【封印時】Lv2-3相手破壊時：相手スピ/アル1バウンスで疲労残 | 合体条件無視／【合体時】Lv3ア時：相手スピ1BP-7000＆BP0破壊 | 今書ける（`constraint` `ignoreBraveCondition` / `triggered` `onDestroy` `condition.soulCoreIn`, `pay`, `return`, `remainOnFieldSelf` / `triggered` `whileCombined`, `bpMinus`, `destroy`） |
| BS39-RV028 | そびえる机山群 | nexus | Lv1-2：自分が《封印》したときBP6000以下相手スピ/アル1破壊 | Lv2：神皇/十冠自スピは相手効果で手札/デッキに戻らない | 今書ける（`fieldEvent` `ownKeywordActivated` `fuuin`, `destroy` / `immunityGrant` `bounce` `toDeck`） |
| BS39-RV030 | 偶像の館 | nexus | Lv1-2：自分が《封印》したとき相手スピ/アルのコア1→リザーブ | Lv2：神皇/十冠召喚時相手スピ/アル1のコアを1個になるようリザーブへ | 今書ける（`fieldEvent` `ownKeywordActivated` `fuuin`, `removeCores` / `fieldEvent` `ownSpiritSummoned`, `removeCores` `downTo:1`） |
| BS39-RV031 | 終末描かれしキャンバス | nexus | 【封印時】Lv2自ア：BP比べ紫/緑神皇破壊時相手ライフ1減（重複不可） | 自ア：神皇/十冠は疲労相手スピ/アル指定アタック可 | 今書ける（`constraintGrant` `canDirectAttack` / `fieldEvent` `ownSpiritBattleLost` `condition.soulCoreIn` `uniqueByName`, `lifeCrush` ※相打ち除外の既存仕様） |
| BS39-RV032 | 巨木の門 | nexus | Lv1-2：自分が《封印》したときターン中自スピ1BP+10000 | Lv2：神皇/十冠相手消滅/破壊時ボイド1→リザーブ | 今書ける（`fieldEvent` `ownKeywordActivated` `fuuin`, `timedEffect` `bp` / `fieldEvent` `ownSpiritDestroyed`・`ownSpiritVanished`, `placeCores`） |
| BS39-RV033 | 月光集める塔 | nexus | 【封印時】Lv2：「装甲」持ち自スピは指定色の相手ブレイヴ効果を受けない | 自手札相手効果耐性 | 足りない部品（`braveImmuneGrant` に `condition`（`soulCoreIn`）が無い） |
| BS39-RV034 | 遥かなる衛星砲 | nexus | Lv1-2：自分が《封印》したとき相手スピ1バウンス | Lv2相手ア：相手アルアタック時自身破壊でそのアルバウンス | 今書ける（`fieldEvent` `ownKeywordActivated` `fuuin`, `return` / `fieldEvent` `opponentUltimateAttacked`, `pay`, `destroy` `self`, `return`） |
| BS39-RV035 | 定規山脈 | nexus | Lv1-2：自分が《封印》したとき手元スピ1回収可 | Lv2相手ア：シンボル2以上相手スピ/アルアタックでライフ減らない | 今書ける（`fieldEvent` `ownKeywordActivated` `fuuin`, `moveCards` `from:"tegamoto"` / `lifeGuard`） |
| BS39-RV037 | 未完成の古代戦艦：羅針盤 | nexus | Lv1-2：自分が《封印》したときコスト5以下相手スピ/アル1破壊 | Lv2：「古代戦艦」自ネク全Lv2扱い | 今書ける（`fieldEvent` `ownKeywordActivated` `fuuin`, `destroy` / `levelAs` `ownNexusesAll`） |
| BS39-RVX01 | 金牛龍神ドラゴニック・タウラス | spirit | 【封印中】Lv3ア時：光導/星魂1体につき赤シンボル+1 | 【真・激突】／Lv2-3ア時：ブロック時シンボル差ぶん相手ライフ→トラッシュ | 足りない部品（`lifeCoresBySymbolDiff` の送り先 `dest: "trash"` 指定：現在リザーブ固定） |
| BS39-RVX02 | 双魚賊神ピスケガレオン | spirit | 召喚時：相手全コア1トラッシュ＋《封印中》次の自スタートステップまで相手アル召喚不可 | Lv2：神皇/十冠/星魂破壊時相手手札1破棄 | 足りない部品（`timedEffect` `duration` の「次の自分のスタートステップまで」＋コスト不問のアルティメット召喚不可ルール） |
| BS39-RVX03 | 白羊樹神セフィロ・アリエス | spirit | 【封印中】Lv2-3ア/ブ時：ターン1回復 | 遊精/爪鳥/異魔神以外の召喚は疲労召喚／Lv3：全スピ/アルのコア取り除けない | 今書ける（`globalConstraint` `summonExhausted` / `triggered` `condition.soulCoreIn`, `refresh` / `globalConstraint` `coresProtected` ※系統「異魔神」参照のみ） |
| BS39-X01 | 超・十二神皇エグゼシードF | spirit | 【超封印】ア時：SCライフでターン中最高Lv／【封印中】【炎走破】 | なし | 足りない部品（`【炎走破】`：複数破壊＋指定アタック＋バトル終了時に破壊体数ぶんライフ減少） |
| BS39-X02 | 巳の十二神皇ティアマドー | spirit | 【封印】ア時／【封印時】【神撃】／【封印時】【神軍】手札とトラッシュから神皇1ずつ無償召喚 | なし | 足りない部品（`【神撃】`：ライフ1ボイド送りのブロックコスト強制） |
| BS39-X03 | 超・十二神皇ゲイル・フェニックスZ | spirit | 【封印時】Fl【雷神速】コスト4召喚／【封印】ア/ブ時／【封印時】Lv2 Fl【雷飛翔】 | なし | 足りない部品（`【雷神速】`：`flashSummonFromHand` のコスト置換 `costAs`／`【雷飛翔】`：アタック時フラッシュの1コスト回復＋自コア数以下アンブロ） |
| BS39-X06 | 戌の十二神皇グリードッグ | spirit | 【封印】ア時／【封印時】【強奪】相手手札全公開・マジック1破棄し即時無償発揮 | Lv3お互いア：ターン3まで相手手札減少時神皇/十冠1回復 | 足りない部品（`【強奪】`：相手手札全公開・マジック破棄・即時無償発揮） |
| BSC29-014 | 神皇の時計台 | nexus | 【封印時】Lv2：「十二神皇」自スピ全BP+5000 | 「十二神皇」召喚時、6色から1色指定しこのネクサスを指定色シンボル2つにする | 足りない部品（召喚時の色1色指定によるネクサスシンボルの指定色2つ化） |
| LM16-05 | バトルスピリッツ ダブルドライブ | nexus | 【封印時】Lv2相手ア：自ライフ減少時、減ったライフ1個につきボイド1→自スピ | 神皇/十冠召喚時ターン1ドロー | 足りない部品（`withLifeReducedCount` の `placeCores` 対応：現在 `draw` 専用で `lifeReducedThisEvent` が `placeCores` で効かない） |

---

## 2. `ACCEL_CARDS.md` 再仕分け一覧（非重複45枚／重複6枚は上表）

※ 重複6枚の再仕分け結果：`BS39-039` は §2.4 により **今書ける** に昇格、`BS37-059`・`BS37-X05`・`BS38-RV002`・`BS38-XX02`・`BS39-065` の5枚は引き続き **足りない部品**。

| cardId | 名前 | 種類 | 節の中身を短く | ほかの節が使うもの | 分類 |
| --- | --- | --- | --- | --- | --- |
| BS37-012 | 庚の加速龍タービュランス | spirit | Main【アクセル4(2)】：2ドロー | 召喚時：手元【アクセル】スピ好きなだけ無償召喚／Lv2ア時：BP15000以下相手スピ1破壊 | 今書ける（`handActivated`, `draw`, `redirectUsedMagic` / `triggered`, `summon` `onlyFrom:"tegamoto"` `pick.hasAccel` `repeatWhileChosen`, `destroy`） |
| BS37-014 | ミストバット | spirit | なし（参照のみ） | Lv1-2：自分の【アクセル】発揮後リザーブ1→ライフ（重複不可） | 今書ける（`fieldEvent` `ownKeywordActivated` `accel` `uniqueByName`, `placeCores`） |
| BS37-015 | 美麗鬼アラ | spirit | Fl【アクセル3(2)】：1ドロー | 召喚時：手元【アクセル】スピ1枚につき1ドロー | 今書ける（`handActivated`, `draw`, `redirectUsedMagic` / `triggered`, `draw` `countCounter.ownTegamotoCards`） |
| BS37-016 | 獅死龍王リチャード1世 | spirit | なし（参照のみ） | 破壊時：相手コア1トラッシュで疲労残／Lv2-3ア時：自分の【アクセル】効果で相手スピ/アル消滅・破壊時ライフ1減 | 足りない部品（`fieldEvent` `destroyedByOwnEffect` の【アクセル】効果限定：通常スピリット効果と区別できない） |
| BS37-018 | 戦鬼ナサローク | spirit | なし（参照のみ） | 破壊時：手元かトラッシュの【アクセル】スピ1回収 | 今書ける（`triggered`, `moveCards` `from:"tegamoto"` `alsoFrom:"trash"` `pick.hasAccel`） |
| BS37-020 | クルセイダージェネラス | spirit | Fl【アクセル3(2)】：相手が相手スピ1破壊→自分が自スピ1破壊 | 召喚時：手元【アクセル】スピ1枚につき相手スピコア1→リザーブ | 今書ける（`handActivated`, `destroy`, `redirectUsedMagic` / `triggered`, `removeCores` `countCounter.ownTegamotoCards`） |
| BS37-023 | 戦鬼ムルシエラ | spirit | Fl【アクセル6(3)】：コア3以下相手スピ/アル全破壊 | 手元から召喚時：デッキ上3枚まで破棄し1枚につきコスト-1 | 足りない部品（手元から召喚時のデッキ破棄コスト軽減：`selfSummonCost` `millDeckUpTo` が手元召喚に対応していない） |
| BS37-026 | ロードバシリー | spirit | Fl【アクセル3(2)】：相手スピ1疲労 | Fl『お互いのアタックステップ』：手元からリザーブ払いで召喚可 | 足りない部品（手元からのフラッシュ召喚：`flashSummonFromHand` は手札専用） |
| BS37-027 | ヒルスビートル | spirit | なし（参照のみ） | 【神速】／召喚時：手元緑【アクセル】スピ1無償召喚→ボイド2→自スピ | 今書ける（`keyword` `soku` / `triggered`, `pay`, `summon` `onlyFrom:"tegamoto"` `pick.hasAccel`, `placeCores`） |
| BS37-028 | 蜂人ルリモン・B | spirit | Fl【アクセル2(1)】：自スピ1BP+5000 | Fl『お互いのアタックステップ』：手元からリザーブ払いで召喚可 | 足りない部品（手元からのフラッシュ召喚：`flashSummonFromHand` は手札専用） |
| BS37-030 | ウィリー・コヨーテ | spirit | なし（参照のみ） | ア時：ボイド1→自身／Lv2-3：自分の【アクセル】発揮後回復 | 今書ける（`triggered`, `placeCores` / `fieldEvent` `ownKeywordActivated` `accel`, `refresh`） |
| BS37-043 | 恐竜機ブラキオックス | spirit | なし（参照のみ） | 【超装甲：赤/紫/青】／Lv2自メイン：【アクセル】持ち自スピ召喚時ボイド1→自身 | 今書ける（`keyword` `choSoko` / `fieldEvent` `ownSpiritSummoned` `subjectFilter.hasAccel`, `placeCores`） |
| BS37-045 | 恐竜機トリケラ・ビークル | spirit | なし（参照のみ） | ア時：相手スピ1バウンス可→【アクセル】自スピ1バウンス／【合体時】Lv2ア/ブ時：ターン1回復 | 今書ける（`triggered`, `pay`, `return` `filter.hasAccel` / `triggered` `whileCombined`, `refresh`） |
| BS37-049 | レーシングペンタン | spirit | Fl【アクセル4(2)】：相手スピ/アル1シンボル0固定 | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 足りない部品（手元から破棄して相手効果のライフ減少を無効化する器） |
| BS37-051 | 戊の水猿スシェーナ | spirit | なし（参照のみ） | 召喚時：デッキ上4オープン、想獣スピ1か【アクセル】スピ1回収、残り破棄 | 今書ける（`triggered`, `sequence`, `revealOpen`, `moveCards` `pick.anyOf` `hasAccel`） |
| BS37-053 | 美食の妖精ロゼット | spirit | なし（参照のみ） | Lv1-3お互いア：自分の【アクセル】発揮後1ドロー／Lv2-3相手破壊時：1ドロー＆同状態残 | 今書ける（`fieldEvent` `ownKeywordActivated` `accel`, `draw` / `triggered` `onDestroy`, `sequence`, `draw`, `remainOnFieldSelf`） |
| BS37-054 | 庚の猿王子アンガダ | spirit | なし（参照のみ） | 「猿」「申」相手効果破壊時疲労残／Lv2-3お互いア：自分の【アクセル】発揮後相手スピ1BP-5000＆BP0破壊 | 今書ける（`reviveOnDestroy` / `fieldEvent` `ownKeywordActivated` `accel`, `bpMinus`, `destroy`） |
| BS37-055 | 猿道士オンコット | spirit | Fl【アクセル8(4)】：自黄スピ全に黄シンボル+1 | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 足りない部品（手元から破棄して相手効果のライフ減少を無効化する器） |
| BS37-060 | 巨人王子ラクシュマナ | spirit | Main【アクセル3(2)】：2ドロー2破棄 | 手元：このカードのシンボルをフィールドにあるものとして扱う | 足りない部品（手元のカードのシンボルをフィールド扱いする継続効果） |
| BS37-061 | 巨人王子シャトルグナ | spirit | Fl【アクセル3(2)】：コスト4以下相手スピ1破壊 | 手元：このカードのシンボルをフィールドにあるものとして扱う | 足りない部品（手元のカードのシンボルをフィールド扱いする継続効果） |
| BS37-062 | 巨人姫シーター | spirit | なし（参照のみ） | 召喚時：手元【アクセル】スピ2枚につきボイド1→自スピ／Lv2-3相手ア：闘神はアンブロ相手をブロック可 | 今書ける（`triggered`, `placeCores` `countCounter.div` `ownTegamotoCards` / `constraintGrant` `canBlockUnblockable`） |
| BS37-064 | ナマケル | spirit | なし（参照のみ） | Lv1-2：手元【アクセル】スピ1枚につきデッキ破棄+1（重複不可）／Lv2自エンド：相手デッキ1破棄 | 足りない部品（手元【アクセル】スピリット枚数に比例するデッキ破棄枚数加算の継続効果） |
| BS37-065 | 巨人王子バラタ | spirit | なし（参照のみ） | Lv1-2：手元【アクセル】スピ1枚につきBP+3000 | 足りない部品（`AuraCounter` に `ownTegamotoCards` が無い） |
| BS37-066 | イボイノコング | spirit | なし（参照のみ） | ア時：相手合体ブレコスト0扱いでコスト4以下相手スピ1破壊／Lv2自ア：手元【アクセル】スピ1枚につき相手手札マジックコスト+1 | 今書ける（`triggered`, `timedEffect` `braveCostAs` `duration:"effect"`, `destroy` / `costMod` `amount:1` `amountCounter.ownTegamotoCards` `fromHandOnly`） |
| BS37-070 | 鳥巨人ジャターユ | spirit | Fl【アクセル5(青2黄1)】：コスト5以下相手スピ1破壊 | 召喚時：手元【アクセル】スピ1枚につきコスト6以下相手スピ1破壊 | 今書ける（`handActivated`, `destroy`, `redirectUsedMagic` / `triggered`, `destroy` `countCounter.ownTegamotoCards`） |
| BS37-071 | 帝釈天将インドラ | spirit | なし（参照のみ） | 手札召喚時：手元【アクセル】スピ1枚につきコスト-2／召喚時：コスト合計12破壊／Lv2ア時：自コスト以下破壊でライフ1減 | 今書ける（`costMod` `scope:"self"` `beforeReduction` `amount:-2` `amountCounter.ownTegamotoCards` / `triggered`, `destroy` `budget`, `pay`, `lifeCrush`） |
| BS37-CP01 | 加速戦士リボル・レッド | spirit | Main【アクセル3(2)】：デッキ上3オープン、【アクセル】全回収、残り下 | Lv2-3ア時：カード名の異なる「加速戦士」1体につき1ドロー | 足りない部品（`EffectCounter` にカード名重複を除いた「加速戦士」体数カウンタが無い） |
| BS37-CP02 | 加速戦士ゲイル・グリーン | spirit | Main【アクセル3(2)】：デッキ上3オープン、【アクセル】全回収、残り下 | 召喚時：カード名の異なる「加速戦士」1体につきボイド1→自身 | 足りない部品（`EffectCounter` にカード名重複を除いた「加速戦士」体数カウンタが無い） |
| BS37-CP03 | 加速戦士イエロー・マーリン | spirit | Main【アクセル3(2)】：デッキ上3オープン、【アクセル】全回収、残り下 | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 足りない部品（手元から破棄して相手効果のライフ減少を無効化する器） |
| BS37-X03 | 加速癸鳥エアイレイザー | spirit | 特殊【アクセル5(緑2白2)】：自ア相手マジック使用時効果発揮前に使用し無効化 | 召喚時：相手スピ/アル2疲労 | 足りない部品（`handActivated` の相手マジック使用割り込み＋即時無効化） |
| BS37-X06 | 維持神ヴィシューテン | spirit | なし（参照のみ） | Sバースト／Lv1-2：手元【アクセル】スピ枚数以下コストのマジック使用不可／Lv2ア/ブ時：手元青【アクセル】スピ1回収で回復 | 足りない部品（`magicRestriction` `costLimitAll` の `EffectCounter` 対応：`maxCost` 固定数値のみ） |
| BS38-045 | 広目天将ビルバクシャ | spirit | なし（参照のみ） | 召喚時：デッキ上3オープン【アクセル】スピ全手元、残り破棄／Lv2-3ア時：手元【アクセル】スピ枚数以下コスト相手スピ1破壊 | 今書ける（`triggered`, `revealOpen`, `moveCards` `dest:"tegamoto"` `pick.hasAccel` / `triggered`, `destroy` `filter.maxCostPer.ownTegamotoCards`） |
| BS38-077 | スクロールドロー | magic | なし（参照のみ） | 手札：手元【アクセル】スピ1枚につきコスト-1／Fl：コスト6以下破壊→2ドロー2破棄 | 今書ける（`costMod` `scope:"self"` `beforeReduction` `amount:-1` `amountCounter.ownTegamotoCards` / `magic`, `destroy`, `if`, `draw`, `discard`） |
| BS38-CP07 | 丙の木猿ナラ | spirit | Fl【アクセル3(黄1青1)】：手札【アクセル】スピ1手元置きで1ドロー | 召喚時：手元緑/黄/青【アクセル】スピ好きなだけ回収 | 今書ける（`handActivated`, `pay`, `moveCards` `from:"hand"` `dest:"tegamoto"`, `draw`, `redirectUsedMagic` / `triggered`, `moveCards` `from:"tegamoto"` `dest:"hand"` `upTo`） |
| BS38-RV012 | キグナ・スワンMk-II | spirit | Fl【アクセル2(1)】：光導/星魂/神皇/十冠自スピ全BP+3000 | 手元：お互いのデッキはデッキ破棄効果でターン4枚以上破棄されない | 足りない部品（手元で発揮する継続効果・`millCap` の手元発火） |
| BS38-RV016 | 星犬ポメラン | spirit | なし（参照のみ） | 相手破壊時：手元黄【アクセル】スピ1回収で疲労残 | 今書ける（`triggered` `onDestroy`, `pay`, `moveCards` `from:"tegamoto"` `dest:"hand"` `pick.hasAccel`, `remainOnFieldSelf`） |
| BS38-RV017 | コグマル | spirit | Main【アクセル1(0)】：デッキ上2オープン好きな順でデッキ上 | 手元：相手の効果で自ライフ減るとき破棄でライフ減らない | 足りない部品（手元から破棄して相手効果のライフ減少を無効化する器） |
| BS39-036 | 果物女王マンゴスティナ | spirit | Fl【アクセル3(2)】：相手スピ1BP-3000＆BP0破壊 | 自メイン：SC載り中【増食】召喚時ボイド1→召喚スピ | 足りない部品（`【増食】`キーワードと【増食】召喚誘発） |
| BS39-RV017 | 妖精神官アンドロメダ | spirit | Fl【アクセル4(2)】：トラッシュ黄カード1回収 | 【トリガーカウンター】：手札から召喚＆黄ヒット時ガード＆回収 | 足りない部品（スピリットの【トリガーカウンター】：現在ブレイヴ専用 `braveTriggerCounter` のみ） |
| BS39-RV021 | 人馬巨人トロイデス | spirit | Fl【アクセル5(3)】：コスト3以下相手スピ/アル3まで破壊、1体につき相手デッキ3破棄 | 手元：このカードのシンボルをフィールドにあるものとして扱う | 足りない部品（手元のカードのシンボルをフィールド扱いする継続効果） |
| BS39-RV022 | 巨人猟兵オライオン | spirit | なし（参照のみ） | 召喚時：相手デッキ12破棄／Lv2：手元青【アクセル】スピ2枚につき青シンボル+1 | 今書ける（`triggered`, `discard` / `symbolAddGrant` `counter.div` `ownTegamotoCards`） |
| BS39-X05 | 美食の妖精神エクレア・シフォン | spirit | Fl【アクセル8(4)】：相手全BP-13000＆BP0全破壊＆破壊スピ数ドロー | Lv2お互いア：手札マジック/【アクセル】無償使用可 | 足りない部品（`magicFreeGrant` の手札【アクセル】無償使用対応） |
| BSC28-030 | ［歌姫戦姫］シエラ・ムルセーヌ | spirit | Fl【アクセル6(2)】：コア2以下相手スピ全バウンス | 【チーム】同じチームの【フレンド】でオープン時手札 | 足りない部品（`【フレンド】`） |
| BSC28-033 | ［学園制服］ダイヤ・ルーン | spirit | Fl【アクセル4(2)】：トラッシュ【歌】マジック1回収 | 【チーム】同じチームの【フレンド】でオープン時手札 | 足りない部品（`【フレンド】`） |
| BSC28-046 | ［学園制服］イエロー・マーリン | spirit | Main【アクセル3(2)】：デッキ上3オープン衣装スピ1回収、残りデッキ上 | 【チーム】自分の【フレンド】でオープン時手札 | 足りない部品（`【フレンド】`） |

---

## 3. 分類ごとの枚数

| 区分 | 今書ける | 段3c待ち（左右の入れ替え） | 異魔神のデータ待ち | 足りない部品 | 合計 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 【封印】関連（BS35〜39・BSC29・LM16） | 58 | 0 | 0 | 56 | 114 |
| 【アクセル】再仕分け（非重複のみ） | 21 | 0 | 0 | 24 | 45 |
| （参考）【アクセル】再仕分け（重複6枚込み） | 22 | 0 | 0 | 29 | 51 |
| **全体合計（重複除外・実枚数）** | **79** | **0** | **0** | **80** | **159** |

※ `BS38-RV032`・`BS39-RVX03` は系統「異魔神」の参照のみで、左右合体や異魔神カードデータを要しないため「今書ける」に含めた。

---

## 4. 足りない部品まとめ（部品別）

| 部品カテゴリ／部品名 | 対象枚数 | 対象カード | 既存の組み合わせで書けない理由 |
| --- | ---: | --- | --- |
| 継続効果への `condition.soulCoreIn` 追加（`reviveOnDestroy`・`symbolAddGrant`・`familyGrant`・`keyword`・`keywordGrant`・`immunityGrant`・`symbolFix`・`costMod`・`costDelta`・`extraStepAfterAttackStep`・`triggerSuppression`・`braveImmuneGrant`） | 17 | BS35-005, 039, 079, BS36-067, XX01, BS37-037, BS38-017, 034, 039, 046, 075, RV002, RV011, RV035, RVX04, X05, BS39-033, RV033（※重複除く18枚中、他要因併発含む） | これらの `EffectDef` には `AuraCondition`（`soulCoreIn`）を受け取る口が無い（`selfHasSoulCore` のみ、または `condition` 自体が無い）ため【封印時】【封印中】で有効化できない |
| 段4 未実装キーワード（`【飛翔】`・`【呪縛】`・`【突進】`・`【砲撃】`・`【増食】`・`【強奪】`・`【炎走破】`・`【神撃】`・`【雷神速】`・`【雷飛翔】`・`【フレンド】`） | 15 | BS35-X03, BS36-X02, X06, BS37-003, X01, BS39-036, 064, 065, X01, X02, X03, X06, BSC28-030, 033, 046 | 連鎖バトル・相手各ステップ開始時誘発・相手手札マジック強奪・ライフボイド送りブロックコスト・オープン時専用誘発など、固有の解決手順を持つキーワード本体が未実装 |
| 手元常駐効果（手元破棄ライフ減少防止・手元シンボルをフィールド扱い・手元での `millCap`・手元召喚時デッキ破棄軽減） | 9 | BS37-023, 049, 055, 060, 061, CP03, BS38-RV012, RV017, BS39-RV021 | 現在の継続効果走査はフィールド（と一部手札）専用で、手元に置かれたカードの常駐ルール・置換効果・シンボル提供を評価する経路が無い |
| 手札【アクセル】の無償使用／無償発揮・割り込み使用 | 4 | BS37-X03, X05, BS38-XX02, BS39-X05 | `magicFreeGrant` はマジック専用で `handActivated`（アクセル）を無償化できず、相手マジック使用への割り込みやオープン手元置き直後の連続無償発揮も器が無い |
| `flashSummonFromHand` の拡張（手元からの召喚・無償召喚・コスト置換） | 3 | BS35-033, BS37-026, 028（＋BS39-X03 雷神速） | `flashSummonFromHand` は手札・通常コスト支払い固定で、手元参照・`free`・`costAs` を書けない |
| `removeCores` の「ソウルコア以外をボイドへ」指定 | 2 | BS38-RVX02, BS39-RV006 | `removeCores` は移動先 `to` が1つ固定で、ソウルコアだけ除外／別送り先にする分岐が無い |
| トラッシュにある単体カードの完全耐性 | 2 | BS38-074, BS38-RV038 | `trashFrozen` は場からトラッシュ全体へ掛ける器で、トラッシュ内のカード自身を効果対象から外す仕組みが無い |
| `EffectCounter`：カード名重複を除いた「加速戦士」体数 | 2 | BS37-CP01, CP02 | `ownDistinctTeamSpirits` はチーム名専用で、部分一致カード名の種類数を数えるカウンタが無い |
| `AuraCounter` への `ownTegamotoCards` 追加 | 1 | BS37-065 | `EffectCounter` には追加済みだが `AuraCounter` に無いため常時BP+を書けない |
| `magicRestriction` `costLimitAll` の `EffectCounter` 対応 | 1 | BS37-X06 | `maxCost` が固定数値のみで手元枚数に連動させられない |
| 手元【アクセル】枚数によるデッキ破棄枚数加算 | 1 | BS37-064 | `funsaiBonus`・`chimeiBonus` は特定キーワード専用で、一般デッキ破棄への枚数+N継続器が無い |
| `fieldEvent` `destroyedByOwnEffect` のアクセル効果限定 | 1 | BS37-016 | 発生源種別が `spirit` になるため、通常のスピリット効果と【アクセル】効果による消滅/破壊を区別できない |
| スピリットの【トリガーカウンター】 | 1 | BS39-RV017 | 現在の `braveTriggerCounter` はブレイヴ召喚専用で、スピリットカードのトリガーカウンター召喚に対応していない |
| `TimedContent` への期間つき破壊時残存（`reviveOnDestroy`） | 1 | BS37-059 | `TimedContent` に破壊時残存の項目が無い |
| 相手によるライフ減少時のデッキ6枚破棄置換 | 1 | BS35-X04 | `lifeDamageMillGuard` はアタック限定・1枚条件判定専用で、効果減少や固定6枚破棄での無効化を書けない |
| 継続の相手ライフ減少コアのボイド送り | 1 | BS35-073 | `lifeDamageCoresTo` は `timedEffect` 専用かつアタックダメージ限定で、効果による減少を含む継続ルールが無い |
| `exhaust` のゲーム中回復不可 | 1 | BS35-XX01 | `noRefreshUntilOwnEndSteps` にゲーム終了までの持続が無い |
| `globalConstraint` `burstActivationCost` の自アタッカー系統限定 | 1 | BS36-052 | 場にいる間つねに掛かる設計で、`whileOwnAttackerFamily` が無い |
| 自分の効果で手札から破棄されるときの置換無償召喚 | 1 | BS36-056 | `freeSummonFromHandOnDiscardedByOpponent` は相手の効果限定 |
| 自ネクサスすべてへの相手効果耐性付与 | 1 | BS36-XX02 | `immunityGrant`・`constraintGrant` の対象がスピリット/アルティメットのみでネクサスに付与できない |
| `triggered` `onSummon` の「本来のコストを支払って召喚したとき」判定 | 1 | BS37-XX01 | 軽減・無償・コスト変更なしで本来のコスト全額を支払ったかを記録・判定する条件が無い |
| `costDelta` の合体スピリット限定（`combinedOnly`） | 1 | BS38-064 | `uncombinedOnly` のみで合体スピリットだけに絞れない |
| `TargetFilter`/`destroy` の「最もコアの置かれている相手」 | 1 | BS38-RV006 | `highestCost`・`highestBp`・`highestLevel` はあるがコア数最大の絞り込みが無い |
| お互い手札1枚同時破棄＋破棄カードのコスト比較分岐 | 1 | BS39-012 | `discard side:"both"` は順次処理で、両者が破棄したカード同士のコストを比較する `IfCond` が無い |
| 特定カード名の自効果デッキ破棄時召喚＋自デッキ破棄スピリット枚数カウンタ | 1 | BS39-031 | `freeSummonFromHandOnOwnDeckMill` は相手デッキ破棄専用で、自デッキ破棄・発生源カード名指定・破棄スピリット枚数参照が無い |
| ターンの最初のアタック時に通常アタックで疲労しない制約 | 1 | BS39-032 | `canDirectAttack.noExhaust` は指定アタック専用で、通常アタックの非疲労化が無い |
| ライフのソウルコアとスピリットのコア1個の入れ替え | 1 | BS39-034 | ライフとフィールド間でソウルコアと通常コアを1個ずつ同時入替するアクションが無い |
| `battleLockWhileBattling` `lock:"magic"` の手札限定 | 1 | BS39-047 | 手札と手元のマジックを区別する `fromHandOnly` が無い |
| `costMod` `mode:"set"` の自アタッカー条件 | 1 | BS39-077 | `condition` に「特定系統・色の自スピリットがアタック中」が無い |
| `lifeCoresBySymbolDiff` のトラッシュ送り指定 | 1 | BS39-RVX01 | 送り先がリザーブ固定で `dest: "trash"` が無い |
| `timedEffect`「次の自スタートステップまで」＋コスト不問のアルティメット召喚不可 | 1 | BS39-RVX02 | `duration` に次の自スタートステップが無く、`cantSummonByCostForPid` はコスト上限付き |
| 召喚時の色1色指定によるネクサスシンボル2つ化 | 1 | BSC29-014 | 召喚コスト軽減計算の中で任意の色1色を宣言してネクサスシンボルを2つにする仕組みが無い |
| `withLifeReducedCount` の `placeCores` 対応 | 1 | LM16-05 | `lifeReducedThisEvent` の書き換え処理が `draw` 専用で `placeCores` に効かない |
| （複合）`treatAsUnblocked` コスト4以上ブロッカー・`burst` セット中耐性・`magicNegate` バースト無効化・手札/トラッシュ系統付与 | （上記に含む） | BS38-039, BS39-RV006, BS36-XX01, BS38-RV011 | それぞれ他の不足部品と併発しているため個別にも実装が必要 |
