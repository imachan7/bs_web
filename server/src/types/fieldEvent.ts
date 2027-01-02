// フィールドイベントの種類 FieldEvent（kind:"fieldEvent" の event。「〜されたとき」の引き金）

// フィールドイベント誘発（data.md 5.1 のイベント層の追加分）。
// TriggerEvent は「効果の発生源となったスピリット自身に起きたこと」を起点とするが、
// fieldEvent は「フィールド上の他のスピリットに起きたこと」に対してネクサス等が反応する場合に使う
// （相手によってライフが減った／自分のスピリットが破壊された、など）。
// 許可集合を定数配列で持ち、型はそこから導く。カードデータ JSON は型検査を通らないため、
// validate-cards が同じ集合で kind:"fieldEvent" の event を検査する（誤記すると無言で一度も発火しない。
// burst の BURST_EVENTS と同型）。新しいイベントを足すときはここへ追加し、発火点も用意すること
export const FIELD_EVENTS = [
    "ownSeimeiLifeCharged", // 持ち主の【聖命】の効果でライフにコアが置かれたとき（placeCores の void→life が、【聖命】持ちの発生源から解決されたときだけ発火。BS09-064天駆ける方舟）
    "ownLifeDamaged", // 相手によって自分のライフが減らされたとき
    "ownLifeLost", // 原因を問わず自分のライフが減ったとき。「相手によって」の限定は ownLifeDamaged
    "opponentLifeLost", // 相手のライフが減ったとき（原因を問わない）
    "ownSpiritDestroyed", // 自分のスピリットが破壊されたとき
    "opponentSpiritDestroyed", // **相手の**スピリットが破壊されたとき、持ち主から見た相手側のフィールドから発火（手段を問わない＝バトル・効果のどちらでも。BS04-X14 魔界七将パンデミウムLv1-3：『お互いのアタックステップ』「相手のスピリットを破壊したとき」。2026-09-12 ユーザー確認）
    "anySpiritAttacked", // 両陣営どちらかのスピリットがアタックを宣言したとき（self はアタックしたスピリット。魔帝の墓標Lv2）
    "opponentUltimateAttacked", // 相手のアルティメットがアタックを宣言したとき（self はアタックしたアルティメット。anySpiritAttacked と同じ地点で、アタックした側から見た相手のフィールド発生源からだけ発火。BS24-X03）
    "ownUltimateAttacked", // 自分のアルティメットがアタックを宣言したとき（self はアタックしたアルティメット。アタックした側のフィールド発生源からだけ発火。BS24-039）
    "opponentDrew", // 持ち主から見て相手がデッキからカードをドローしたとき（GameState.draw から発火。シダフクロウ）
    "opponentDrewByEffect", // 持ち主から見て相手が**効果で**（ドローステップ以外で）ドローしたとき（GameState.draw の fromDrawStep が false のときだけ発火。#26：ドローステップの枚数+2は該当しない。BS13-067光導く巨塔Lv2）
    "ownDrew", // 持ち主自身がデッキからカードをドローしたとき（GameState.draw から発火。1回のドローで複数枚引いても1回のみ。Q22566。BS24-088）
    "anyEffectDrewAtLeastTwo", // 効果の解決終了時、その効果で割り込みなく2枚以上ドローしたプレイヤーがいたとき（Q5413・Q29479。効果の出口で1回だけ発火）
    "anyNexusDestroyed", // 自分か相手を問わず、フィールドのネクサスが破壊されたとき発火（バウンスは対象外）
    "ownBofuExhausted", // 自分のスピリットの【暴風】の効果で相手のスピリットが疲労したとき、その**【暴風】の持ち主**のフィールドから発火する（疲労1体につき1回）。exhaustSpirit が cause から発火させる（BS06ミストラルコア）
    "ownHyohekiUsed", // 【氷壁】を発揮して自身を疲労させた時点で発火する（無効化が実際に成功したかは問わない。2026-09-07 ユーザー確認）。triggers.payMagicNegateが発火させる。eventTargetIsSelf:trueと組み合わせて発生源自身限定にする（BS12-032蹴激皇ヴィーザルLv2-3）
    "ownNexusDestroyed", // 自分のネクサスが破壊されたとき、持ち主側のフィールドから発火（バウンスは対象外。シャークハンマー）
    "ownMagicUsed", // 自分がマジックの効果を使用したとき（resolveMagicの効果実行後に発火。緑芽吹く原野）
    "ownSpiritBlocked", // 自分のスピリットが相手のブロック宣言を受けたとき、持ち主のフィールド発生源から発火（targetInstanceId=ブロッカー。花の子リップ）
    "ownSpiritUnblocked", // 自分のスピリットがアタックし、ブロックされずに解決されたとき（self＝アタックしたスピリット。持ち主のフィールド発生源から発火。onUnblocked と同じ地点・同じ列で解決する。BSC34-X06-3）
    "ownSpiritDeclaredBlock", // 自分のスピリットがブロックしたとき、持ち主のフィールド発生源から発火（self=ブロックしたスピリット自身。GameEngine.finishBlockDeclarationから発火。BS10-088天貫く塔の城）
    "anySpiritDeclaredBlock", // 両陣営どちらかのスピリットがブロックを宣言したとき（self=ブロックしたスピリット。BS14-083氷結した瀑布：バトル参加者のBPで判定するため、アタッカー側の anySpiritAttacked と対になる）
    "ownFunsaiMilled", // 自分のスピリットの【粉砕】が相手のデッキをトラッシュへ送ったとき（発火は粉砕解決ごとに1回。repeatPerCount指定時は実破棄枚数ぶんアクションを繰り返す）
    "opponentHandAdded", // 持ち主から見て相手の手札にカードが加えられたとき（notifyHandGainedから発火。犬人マードック／英雄の喪失）
    "anyHandAdded", // 両陣営どちらかの手札にカードが加えられたとき（ドローステップ含む・notifyHandGainedから両フィールドへ発火。eventInfo.gainerPid＝増えた側、eventInfo.handCountAfter＝増えた後の手札枚数。N3・BS35-X06）
    "opponentHandReduced", // 持ち主から見て相手の手札からカードが離れたとき（queueHandReduced→fireQueuedHandReduced から発火。結果として枚数が減っていなくても・手札の使用でも発火：Q6301・Q6302。BS39-X06）
    "ownHandDiscardedByEffect", // お互いの効果によって自分の手札が破棄されたとき（notifyHandDiscardedByEffect から発火。カードの使用・召喚・配置等は含まない。BS38-065）
    "ownHandDiscardedOrPlacedToTegamotoOrTrash", // 自分のカードが手札から破棄されたか手元/トラッシュに置かれたとき（F5253-32・BS53-056 Q8397/Q8398/Q8400。破棄されて召喚・手元へ置き換わっても発火。手元↔トラッシュの移動は含まない）。handPlacedPick は必須
    "ownTrashCardPlaced", // C15A-10（CB15-017・Q14405）：領域を問わず自分のトラッシュに条件一致カードが置かれたとき（notifyTrashGained から発火）。placedPick は必須
    "ownHandOrTegamotoLostByOpponentEffect", // 相手の効果によって自分の手札か手元（裏向きを含む）のカードが破棄または除外されたとき（notifyHandDiscardedByEffect・commitTegamotoDiscardOrExclude・excludeCardsFromHand から発火。G50-11・BS50-044）
    "ownSpiritCoresRemovedByOpponent", // 自分のスピリット上のコアが相手の効果でリザーブ/トラッシュへ置かれたとき（eventCount=影響を受けた自分のスピリット数。極光の大地）
    "ownSpiritSummoned", // 自分のフィールドにスピリットが召喚されたとき（doSummonの召喚時効果・転召の解決後に発火）。**self には召喚されたスピリットが渡る**（selfOverride）ため、maxBpFromSelf で「召喚されたスピリットのBP以下」を表現できる（BS04七龍帝の玉座Lv2／鋼葉の樹林Lv2）
    "anySpiritSummoned", // 両陣営どちらかのスピリットが召喚されたとき、両者のフィールド発生源から発火（ownSpiritSummoned と同じ地点・同じ eventInfo。self には召喚されたスピリットが渡る。subjectSide で召喚された側を絞る）
    "opponentDeckMilled", // 相手のデッキがトラッシュへ送られたとき（millDeckから発火。eventCount=実破棄枚数。minEventCountで「一度に◯枚以上」を表現。BS04アリゲイド。bySelfEffectOnlyで「このスピリットの効果で破棄したとき」に絞れる）
    "ownChimeiMilled", // 自分のスピリットの【地鳴】が相手のデッキをトラッシュへ送ったとき（mill ハンドラが発火。**self には【地鳴】の持ち主のスピリットが渡る**ので subjectFilter.excludeSelf で「このスピリット以外の」を表す。condition {lastMilledHasEx} で「EXシンボルを持つカードを破棄した」）
    "ownUTriggerHit", // 自分のアルティメットのUトリガーがヒットし、ヒット効果の段に進んだとき（uTriggerAfter から発火。self＝そのアルティメット。ヒット効果の対象がいなくても出る。ダブルヒットでも1回。C12。repeatPerCount を付けるとヒットした札ごとに繰り返す＝「ヒットするたび」Q22624）
    "ownUTriggerGuarded", // 自分のアルティメットのUトリガーで、置かれた札が1枚でもガードしたか全体がガードされたとき。ヒット効果が出たかは問わない（Q871）。アルティメットが場にいないときは出ない
    "opponentUTriggerPlaced", // 相手のUトリガーで自分のデッキの札がトラッシュに置かれた後（uTriggerAfter から、置かれた側＝防御側のフィールドへ発火。置かれた札は eventInfo.uTriggerPlacedCardIds。ミス・ガードでも置かれていれば出る。SD28-004）
    "ownUTriggered", // 自分のアルティメットのUトリガーが発揮された後（デッキ0枚・ミス・場を離れていても常に。Q836）
    "ownDeckMilled", // 自分のデッキが破棄されたとき（eventCount＝破棄枚数）
    "ownDeckMillPrevented", // 自分の効果による相手のデッキ破棄が、相手の効果で1枚も破棄できなかったとき（破棄を起こした側のフィールドから発火。self＝破棄を起こした発生源のスピリット。デッキ切れの0枚は含まない。BS19-X06）
    "ownNexusDeployed", // 自分のフィールドにネクサスが配置されたとき（通常の配置・効果による配置・復活のいずれからも発火。BS04栄光の表彰台）
    "opponentMagicUsed", // 相手がマジックの効果を使用したとき（resolveMagicから発火。eventInfoにcost/timingを載せ、magicCostEquals・magicTimingで絞る。BS04氷の女神フリッグ）
    "anySpiritReturnedToHand", // 両陣営どちらかのスピリットがフィールドから手札に戻ったとき、**両者の**フィールド発生源から発火する（`subjectSide` で主体の陣営を絞る。anySpiritAttacked と同じ形）。ownSpiritReturnedToHand が持ち主側にしか発火しないため、「**相手の**スピリットが手札に戻ったとき」を書くにはこちらが要る（BS12-040 天王神龍スレイ・カエルス【合体時】）
    "ownSpiritReturned", // 自分のスピリットが手札・デッキの上下のどこへ戻っても発火する（ownSpiritReturnedToHand は手札だけ）。戻した効果の発生源の種別（opponentEffectSourceTypes で絞る）を渡す。SD23-011
    "ownSpiritReturnedToHand", // 自分のスピリットがフィールドから手札に戻ったとき、持ち主のフィールド発生源から発火（returnSpiritToHand から。破壊は含まない。**self には戻ったスピリットが渡る**。BS01リターンドロー）
    "opponentSpiritReturnedByOwnMagic", // 自分のマジックの効果で相手のスピリットが手札/デッキに戻ったとき、戻した側（マジックの使用者）のフィールド発生源から発火。1回の戻しの解決につき1回（2体同時に戻しても1回）。BS24-X07
    "ownSpiritExhausted", // 自分のスピリットが疲労したとき、持ち主のフィールド発生源から発火（**self には疲労したスピリットが渡る**。BS02生み出される尖兵Lv2／BS02スクルディア）
    "ownNexusExhausted", // 自分のネクサスが疲労したとき、持ち主のフィールド発生源から発火（**self には疲労したネクサスが渡る**。exhaustNexus と exhaustSpirit（ネクサスの【起動】コスト等）から。26RBS01-108）
    "anySpiritExhausted", // 両陣営どちらかのスピリットが疲労したとき、両者のフィールド発生源から発火（**self には疲労したスピリットが渡る**。BS05藍紫の虚空Lv1）
    "ownSpiritBattleWon", // 自分のスピリットがBP比べで相手のスピリットだけを破壊したとき、持ち主のフィールド発生源から発火（**self には勝ったスピリットが渡り、targetInstanceId には敗者が渡る**＝敗者の絞り込みは partnerFilter。バトル解決の終盤に発火し、順序は『バトル終了時』より後に簡略化。26RDB01-048）
    "ownSpiritBattleLost", // 自分のスピリットがBP比べで相手のスピリットだけに破壊されたとき（相打ちは含まない）、持ち主のフィールド発生源から発火（**self には破壊されたスピリットが渡る**。ownSpiritBattleWon の敗北側の鏡像で、onBattleLose と同じ地点。BS19-091）
    "ownSpiritBattleResolve", // 自分のスピリット/アルティメットがBPを比べる直前（バトル解決時）、持ち主のフィールド発生源から発火（**self にはバトルしている自分のスピリット/アルティメットが渡り、targetInstanceId にはバトルの相手役が渡る**。onBattleResolve と同じ地点・同じ items の列。BS28-070）
    "ownUltimateBattled", // 自分のアルティメットがバトルを開始したとき（onBattleStart と同じ地点・同じ条件。BS24-053「自分の白/青のアルティメットがバトルしたとき」＝バトル開始時と読む。2026-11-23 ユーザー確認済みの表の読み）。**self にはバトルしたアルティメットが渡る**
    "ownSpiritBattleEnded", // 自分のスピリットがバトルし、バトル終了時にまだ生存しているとき、持ち主のフィールド発生源から発火（**self には生存しているバトル参加者が渡る**。onBattleEnd と同じ地点。破壊されて場にいない参加者には発火しない（Q24223・Q17094）。26RBS03-005）
    "battleEnded", // 任意のバトルが終了したとき（ブロックの有無・参加者の生存を問わない）、両者のフィールド発生源から発火（resolveBattleEndActions の1か所。onBattleEnd の後・atBattleEnd 予約の前。selfMode:"source" と組み合わせて使う。BSC24-045-2）
    "ownSpiritBpReached", // 自分のスピリットの実効BPが増減の結果ある値に届いたとき（前回の観測値 < bpReachedAt <= 今回の値）。handleAction の事後処理（GameState.bpSeen との差分）から発火し、**self には届いたスピリットが渡る**。26RBS01-055/X10/X11
    "ownSpiritBpUpByFlash", // 自分のスピリットのBPが、自分のフラッシュ効果の「BPを+する」で増加したとき（recordBp から発火。GameState.flashEffect で判定。**self には増えたスピリットが渡る**）。26RCB01-057
    "opponentSpiritBpReachedZero", // 持ち主から見て相手のスピリットの実効BPが0になったとき（前回の観測値 > 0 で今回0。増加して0になることは無いので減少到達のみ）。fireBpReachedTriggers から発火し、**self にはBP0になったスピリットが渡る**。「ターンで初めて」は oncePerTurn で書く。BS19-091
    "ownSpiritReducedLife", // 自分のスピリットが相手のライフを減らしたとき（アタックでも、そのスピリットの効果でも）。**self にはライフを減らしたスピリットが渡る**（26RBS02-X01「スピリットが相手のライフを減らした時」）
    "ownSpiritDealtLife", // 自分のスピリットのアタックによって相手のライフを減らしたとき、持ち主のフィールド発生源から発火（**self にはライフを減らしたスピリットが渡る**。onLifeDealtの直後。BS06-X22魔界七将ベルゼビート）
    "opponentLifeCoreFromVoid", // 持ち主から見て相手のライフに、ボイドからコアが置かれたとき（原因は問わない）。eventCount＝置かれた個数。repeatPerCount で個数ぶん繰り返せる
    "opponentCorePlaced", // 持ち主から見て相手のフィールド（スピリット/ネクサス上）かリザーブに、**効果によって**コアが置かれたとき。
    // eventCount=置かれたコアの個数。resolveAction が効果1つの前後でコアの居場所を突き合わせ、
    // **増えた側だけ**を合計して発火する（出所は問わない＝リザーブからスピリットへ移したものも1個と数える）。
    // 通常のコアステップ・コスト支払いのような効果によらない動きでは発火しない。
    // sourceColorFilter と組み合わせて使う（SD01-029 蠢く地下墓地Lv1）。docs/design/EFFECT_SOURCE_CONTEXT.md
    "coresGainedFromVoid", // 効果によってボイドからコアが増えたとき（リザーブ・スピリット・ネクサス・ライフのどこに置かれても数える。コアステップ・ルールによるものは含めない）。効果1回の解決ごとに増えた側ごとに1回、eventCount＝増えた個数。subjectSide はコアが増えた側。opponentEffectSourceTypes＝相手の効果の発生源の種別。GameState.lastCoresGained に置き場所を残す（2026-10-23 ユーザー確認）
    "lifeCorePlaced", // どちらかのライフにコアが置かれたとき（出所・原因を問わない）。効果1回の解決ごとに増えた側ごとに1回、eventCount＝置かれた個数。subjectSide はライフが増えた側
    "ownTensho", // 自分の【転召】が解決したとき（dumpAllCoresTenshoが唯一の解決点から発火。eventInfo.families=犠牲になったスピリットのカード静的な系統。BS08関将龍皇ドラグロン：系統「竜人」を持つスピリットで【転召】したとき）
    "anySpiritCombined", // どちらかのスピリットにブレイヴが合体したとき（合体の唯一の入口 attachBrave から両フィールドへ発火）。**self には合体スピリット（ホスト）が渡る**（selfOverride）。subjectSide で自分/相手を絞る（BS11-064 闇の聖剣Lv2＝「相手のスピリットが合体したとき、その合体スピリットは疲労する」）
    "ownCombinedSpiritBattleEnded", // 自分の合体スピリットがバトルし、バトル終了時にまだ生存しているとき、ネクサス等の発生源から発火（GameEngineのonBattleEnd誘発と同じ地点。selfには生存している合体スピリット自身が渡る。BS10-086巨星望む大樹Lv2）
    "anyBraveSummoned", // **両陣営**どちらかのブレイヴが召喚されたとき（スピリット状態・合体を問わない）。発生源の持ち主から見て自分/相手いずれの召喚でも発火するため、エントリには必ずselfMode:"source"を付けて発生源自身を主体にする（BS12-061剣の誕生地Lv2）
    "ownBraveOnlyDestroyed", // 自分の合体スピリットのブレイヴだけが破壊されたとき（ホストは無傷。スピリット状態のブレイヴの破壊は含まない）、持ち主のフィールド発生源から発火（destroyCombinedBrave から。**self には破壊されたブレイヴが渡る**。この時点でブレイヴはトラッシュに置かれている）。BS19-093
    "ownGrandwalkerRefreshed", // 自分の創界神ネクサスが回復したとき（持ち主のフィールド発生源から発火。**self には回復した創界神ネクサスが渡る**。スピリットの「回復したとき」とは別。【転神】中のものは両方起きる。refreshSpirit の入口と、リフレッシュステップの回復から発火。BS50-045-3）
    "ownSpiritRefreshed", // 自分のスピリットが回復したとき、持ち主のフィールド発生源から発火（refreshSpiritの唯一の入口から。**self には回復したスピリットが渡る**）。subjectFilter.excludeSelf と組み合わせて「[カード名]以外の」を表現する（BS13-024武神獣ディアル・ユキムラLv2）
    "anySpiritRefreshed", // 両陣営どちらかのスピリットが回復したとき、**両者の**フィールド発生源から発火する（anySpiritAttackedと同じ形。subjectSideで主体の陣営を絞る。selfには回復したスピリットが渡る。eventInfo.refreshSourceTypeで回復元の効果種別が分かる＝refreshSourceTypeFilterの判定に使う。BS14-085賛美するパイプオルガンLv2：「スピリット/マジックの効果で回復した〜すべてを破壊する」）
    "opponentSummonEffectResolved", // 相手の『このスピリット/ブレイヴの召喚時』効果が**実際に解決された**後（単なる召喚では発火しない。kind:"triggered" trigger:"onSummon" が現在のレベルで有効な状態で1件でもあるときに発火する簡略化。任意発動の未発動・条件不一致まではここでは見分けない。BURST.md）
    "opponentEffectSummoned", // 相手の効果によってスピリット/ブレイヴが召喚された後（BS39-009・CB04-031。バースト判定と、フィールドの誘発〈召喚時と同じ列〉の両方へ渡す）。**self には召喚された個体が渡る**。フィールドの誘発は、スピリットとして場に出たときだけ（合体した状態で出たブレイヴでは出ない）
    "opponentSpiritSwapped", // 相手のスピリットが、手札のカードとの入れ替え（【チェンジ】など。召喚ではない）で入れ替わったとき。**self には入れ替わった後の個体が渡る**。発火は logic/handSwap.ts の swapCardWithFieldSpirit の1か所
    "ownBurstSet", // 自分がバーストをセットしたとき（効果によるセットも含む。setBurst / setBurstFromHand の両方から発火）
    "ownFieldMagicPlaced", // 自分のフィールドにマジックカードが置かれたとき、持ち主のフィールド発生源から発火（placedMagicPick で置かれた札を絞る。発火は notifyOwnFieldMagicPlaced の1か所。F47-41・BSC33-017）
    "opponentBurstSet", // 相手がバーストをセットしたとき
    "ownBurstDiscardedByOpponent", // セットしている自分のバーストが相手によって破棄されたとき（discardBurstOf から発火。self には破棄されたカードの仮想発生源が渡り、破棄された札は eventInfo.discardedCardIds。BS28-040・BS28-043）
    "ownBurstActivated", // 自分のバーストの解決がすべて終わった後。eventInfo.burstCost に発動したカードのコストを載せる
    "opponentBurstActivated", // 相手のバーストの解決がすべて終わった後（ownBurstActivated の鏡。バーストを発動した側の相手のフィールドへ発火。eventInfo.burstCost に発動したカードのコストを載せる。BS24-095）
    "ownKeywordActivated",
    "anyFuuin", // 自分か相手の《封印》で[ソウルコア]がライフに置かれた後、両者のバースト判定へ渡す（PX16-01〜06。発火は keywords/fuuin.ts）
    "ownKeywordResolved", // 自分の【フレンド】【増食】のエントリの解決が終わったとき（残りの行き先まで済んだ後。1回目の「オープンできる」を断ったときは起こさない。#1567）。keywordActivatedFilter でキーワードを絞り、summonedOnly で「召喚したとき」だけに絞る。オープンした札・トラッシュに置かれた札は eventInfo で運ぶ。**self には発揮したスピリットが渡る**ので「このスピリットの【フレンド】で」は selfOnly で書く。その解決の途中で場に出た個体は発生源にならない（Q5952）
    "ownEffectOpenedDeck", // 自分の効果（発生源＝self のスピリット・合体中のブレイヴはその効果）でデッキから1枚以上オープンしたとき（自分／相手どちらのデッキでも。バーストは除く）。出口まで遅らせる（derivedSettle の HELD_EVENTS）。eventInfo で発生源（sourceInstanceId）とオープンしたカードのコスト合計（openedCostTotal）を運ぶ。BS51-081 の効果
    "ownBunshinPlaced", // 自分の【分身】で分身スピリットが場に置かれたとき（召喚ではないので ownSpiritSummoned は起きない。Q789）。**self には置かれた分身スピリットが渡る**。BS23-019
    "opponentSpiritCoresToReserve", // 自分の効果（sourceTypes で種別を指定。省略時はスピリット/ブレイヴ）で、相手のスピリットのコアがリザーブに置かれたとき。**self にはコアを取られたスピリットが渡る**。取られた体ごとに発火する（BS22-058）
    "opponentSpiritCoresEmptied", // 自分のスピリット/ブレイヴの効果の解決で、相手のスピリットのコアが0個になったとき（効果1回の解決につき1回。2体同時に0個でも1回）。removeCores が、効果の持ち主のフィールドへ発火。**self にはコアが0個になったスピリットが渡る**（この時点で消滅済みのこともある）。BS20-017
    "cardPlacedUnderOpponent", // カードが相手のスピリット/アルティメットの下に置かれたとき。**self には置かれた先のスピリット/アルティメットが渡る**。発火先は置かれた先の持ち主から見た相手のフィールド（placeUnder で相手の場に置いたときは置いた側、placeUnderSelf で自分の場に置いたときはその相手）。BS29-067
    "opponentSpiritVanished", // 自分のコア除去効果で相手のスピリットが消滅したとき（維持コア割れの待機に入ったとき。原因は消滅待機の coreRemoval に載せて運ぶ）。消滅の列の中で解決するので、解決する時点で同時の消滅待機が1つも残っていなければ発揮しない（CONFIRMED_RULES 2026-11-26）。同時の消滅グループにつき1回（Q22561 と同じ形）。BS24-064
    "anySpiritVanished", // 両陣営どちらかのスピリット/アルティメットが、原因を問わず消滅したとき（維持コア割れ・コストの支払い・効果）。subjectSide＝消滅した側。同時の消滅グループにつき1回（perDestroyed なら1体ごと）で、解決する時点でグループの消滅待機が1つも残っていなければ発揮しない（Q22561・CONFIRMED_RULES 2026-11-26）。eventCount＝消滅した個体の下のカードの枚数（repeatPerCount で「1枚につき」）。vanishedBy:"ownerAction"＝その持ち主自身の行動（コストの支払い・自分の効果）による消滅だけ。BS27-063・BS27-071
    "ownUltimateDeckMilledMagic", // 自分のアルティメットの「デッキ破棄効果」で、相手のデッキからマジックカードが破棄されたとき（millDeck から発火。eventCount＝破棄されたマジックの枚数。Uトリガーの「置く」は millDeck を通らないので含まない C2。BS24-056・BS24-078）
    "soulCorePlaced", // どちらかの[ソウルコア]が置かれたとき（部品 G）。両者のフィールド発生源から発火し、置き先（個体／リザーブ／トラッシュ）と原因（【覚醒】／効果／操作／支払い）は eventInfo で渡す。個体へ置かれたときは **self にその個体が渡る**ので、「このスピリット」は selfOnly、「自分のスピリット」は subjectSide＋subjectFilter で書く。支払いでトラッシュへ送る経路では発火しない（2026-12-12 判断。取り込み時に確認）
    "opponentSpiritExhaustedByOwnSpiritEffect", // 自分のスピリット/ブレイヴ/マジックの効果で相手のスピリットを疲労させたとき（実際に疲労状態になったときだけ。効果1回の解決につき1回＝2体疲労させても1回）。exhaustSpirit から効果の持ち主のフィールドへ発火。**self には疲労したスピリットが渡る**。eventInfo.causeType に疲労させた効果の種別（sourceTypes の絞り込みに使う。sourceTypes 省略のエントリはスピリット/ブレイヴの効果だけ）
    "ownKourinStacking", // 自分が《煌臨》でカードを重ねるとき（対象・条件確認の後、[ソウルコア]を置く前。Q1086・Q1058・Q6411）。《煌臨》した側のフィールドへだけ発火し、**self には重ね先が渡る**。重ねるカードは eventInfo.kourinCardId で渡し、stackedPick で色・系統・コストを絞る（BS40-018-2・030-2・061-2。#1914）
    "ownKourinStacked", // 自分が《煌臨》したとき（重ねた後。『煌臨時』と同じ列でターンプレイヤーが順番を決める。Q1115・Q1067）。発火先・self・eventInfo は ownKourinStacking と同じ。維持コア不足で消滅するときは『煌臨時』と同じく発揮しない（KOURIN.md §1。ターンの記録だけ残る）
    "ownSoutenCombined", // 自分のブレイヴが【装填】で合体したとき（souten.ts の applySoutenCombine から発火し、解決が終わってから『煌臨時』へ進む。F30-10）。主体 self は合体したスピリット、合体したブレイヴの個体は eventInfo.soutenBraveInstanceId で渡す
    "anyGrandwalkerSkill", // 自分か相手が【神技】を発揮し、派生効果まで解決し終えた後。**self には発揮した創界神ネクサスが渡る**（支払いで Lv が下がった後の個体）。「相手の」は subjectSide で絞り、selfMode:"source" を付ける（付けないと、発揮した側の効果として解決する。anySpiritAttacked と同じ）。発火は grandwalker/skill.ts
    "ownOraclePlaced", // 自分の創界神ネクサスを配置したときの《神託》で、デッキの上からトラッシュにカードを置いた後。**self にはその創界神ネクサスが渡る**。置いた札は eventInfo.oraclePlacedCardIds（placedPick で絞る）。デッキの破棄ではないので ownDeckMilled は出ない（Q614）
    "ownGrandwalkerCoresRemovedByOpponent", // 自分の創界神ネクサスのコアが相手の効果でボイドに置かれたとき（G47-2・BS47-013。takeCoresFromGrandwalker から発火。selfOverride はその創界神ネクサス、eventCount はボイドに置かれたコア数）
    "beforeKeywordPay", // キーワード付き pay 効果のコスト実行直前に割り込む（相手陣営の発生源も拾う。self は発揮したスピリット。FC2-1b。CB02-057-4 Q12996・Q12997）
    "ownKeywordPresented", // 【超進化】で召喚するカードを提示したときに解決する効果（コスト実行より前。F0911-27。CB11-002・003・006・010・013 Q13971・Q13975・Q13980・Q13990・Q13997）
    "opponentSpiritLeftByOwnSpirit", // フィールドにいる自分のスピリットの効果かバトルで、相手のスピリット/アルティメットが離れたとき（Q23045）
    "opponentSpiritLeftByOwnBurst", // G47-28（BS47-XX02 Lv2）：自分のバースト効果で相手のスピリット/アルティメットがフィールドを離れたとき（破壊・消滅・手札/デッキ戻し・除外。同時離脱グループにつき1回）
    "opponentSpiritReturned", // 相手のスピリットが手札/デッキに戻ったとき（CB06-070）。発生源の絞り（source: { kind: "self" } | { kind: "ownSpirit" }）は必須。同じ効果で複数体戻しても1回
    "opponentSpiritLeftField", // 相手のスピリット/アルティメットがフィールドを離れるとき（F3435-32・PB02-G08。原因を問わず、破壊・消滅してトラッシュに置かれるときと手札・手元・デッキに戻るとき。除外は含まない Q18280）。破壊・消滅・戻しの待機の列の中で集め、「フィールドに残る」効果と発揮順を競う（Q18281）。同時離脱はグループにつき1回。主体の種別は subjectFilter で絞る
    "anyChangeResolved", // お互いの【チェンジ】の効果発揮後（入れ替え・破棄・手元置きを含め finishMagicUse 完了時。FCB08-2・CB08-014）。「自分の」は subjectSide:"own"（CB06-XX01・Q23778）
    "ownTenshin", // 自分が【転神】を発揮し、成立したとき（WS-11・BS48-085 Lv2。grandwalker/tenshin.ts から発火。self には【転神】した創界神ネクサスが渡る）
    "ownCountIncreased", // 自分のカウントが増えたとき（裏返したとき・カウントを+する効果のどちらでも。Q1338。eventInfo.countAfter で増えた後の数を運ぶ）
    "ownFlipped", // 自分のスピリット/ネクサス等が転醒したとき（flipCard から発火。絞り込みは裏返る前の面で見る：Q8267・Q8417・Q8436）
] as const
export type FieldEvent = (typeof FIELD_EVENTS)[number]

// バースト条件として書ける出来事（kind:"burst" の event。docs/design/BURST.md）。
// FieldEvent 全体を受け付けると、誘発側の名前（ownLifeLost 等）を書いても型を通り、
// バースト判定（fieldEventTriggers の burstCheck が ownLifeLost→ownLifeDamaged に読み替える側）
// と一致せず無言で発動しなくなる（#1261 フォースクローク）。
// 新しいバースト条件を足すときは、ここへ追加し、発火点（burstCheck に届く経路）も用意すること。
// validate-cards が JSON データ側をこの集合で検査する（型と検査で同じ集合を使う）
export const BURST_EVENTS = [
    "ownLifeDamaged", // 【自分のライフ減少後】原因を問わない（読み替えは burstCheck）
    "ownSpiritDestroyed", // 【相手による自分のスピリット破壊後】等
    "opponentSummonEffectResolved", // 【相手の『このスピリット/ブレイヴの召喚時』発揮後】
    "opponentEffectSummoned", // 【相手の効果によってスピリット/ブレイヴが召喚された後】
    "anySpiritAttacked", // 【相手のスピリット/アルティメットのアタック後】（subjectSide で絞る）
    "opponentHandAdded", // 【相手の効果によって相手の手札が増えた後】
    "anyFuuin", // 【自分か相手の《封印》後】封印した側がどちらでも発動できる（PX16-01〜06）
    "anyGrandwalkerSkill", // 【相手の【神技】発揮後】（subjectSide で絞る）
] as const
export type BurstEvent = (typeof BURST_EVENTS)[number]

// kind:"burst" の event 専用軸と、それを書ける event の許可表。
// 専用軸を対象外の event に書くと、読み手（keywords/burst.ts の burstEventMatches 等）が
// その出来事の情報（破壊された個体・色・BP、召喚時効果の発生源種別…）を受け取れないため、
// 制限が無言で消えて広く発動する（summonSourceTypes 等の fail-open）か、逆に一度も発動しなくなる。
// 型は1つのエントリ型に全軸が並ぶ形なので、JSON 側は validate-cards がこの表で落とす。
// ここに無い軸（sBurst / condition / thenPay / returnSelfToHandAfter /
// activateWhenDiscardedByOpponent）は event を問わず書ける。
// alsoOnVanishByOpponent は byOpponentEffectOnly との併用も要る（validate 側で見る）
export const BURST_EVENT_AXES: Record<string, readonly BurstEvent[]> = {
    summonSourceTypes: ["opponentSummonEffectResolved"],
    alsoOnKourin: ["opponentSummonEffectResolved"],
    subjectSide: ["ownSpiritDestroyed", "anySpiritAttacked", "anyGrandwalkerSkill"],
    subjectKinds: ["ownSpiritDestroyed", "anySpiritAttacked"],
    byOpponentEffectOnly: ["ownSpiritDestroyed", "opponentHandAdded", "opponentEffectSummoned"],
    alsoOnVanishByOpponent: ["ownSpiritDestroyed"],
    destroyedColorFilter: ["ownSpiritDestroyed"],
    destroyedMinBp: ["ownSpiritDestroyed"],
    destroyedAsTarget: ["ownSpiritDestroyed"],
    alsoDrawIfDestroyedColor: ["ownSpiritDestroyed"],
}
