// 効果文の「ことで」が、確認関門（COST_MODEL §10）を通る器で書かれているかの検査。
// 節と効果エントリを1対1に対応づけるのは難しいので、「ことで」の数 ≦ 関門の数 を見る（validate:gaps と同じ割り切り）。
// 関門の一覧は 2026-10-02 の仕分け（docs/design/PAY_GATE_AUDIT.md）で、確認を出すことを確かめた器だけ
import type { CardData } from "../server/src/type"

// action の type（入れ子も数える）
const GATE_TYPES = new Set([
    "pay",
    "placeDeckFaceDownAsSpirit",
    "tenshoCoreSubstitute",
    "reviveLastDestroyedNexus",
    "summonBatchPaidInternal",
    "millUntilMagicCastFree",
    "detachBrave",
    "skipDrawStep",
    "magicNegate",
    "castKourinOriginMagic", // kourinOriginMagic.ts が破棄する煌臨元マジックの選択（「発揮しない」含む）を対話では必ず出す（BS43-057-3）
    "reduceCoresToTotal", // reduceCoresToTotal.ts が代価の事前判定＋対象変更確認→代価支払いを通す（CB10-XX01・Q13967）
    "payUpToCostTiers", // payUpToCostTiers.ts が支払うコストの確認を対話で必ず出す（C13B-16・CB13-X05）
    "returnSpiritAndSummonByName", // returnAndSummonByName.ts が任意確認（requestActivationConfirm）と戻す対象選択を通す（C15B-14・CB15-074）
])
// EffectDef の kind
const GATE_KINDS = new Set([
    "magicNegate",
    "deckMillNegate",
    "spiritBeforeOpponentMill", // millInterrupt が破棄/無償召喚/使わないを必ず聞く（BS43-RV003 等）
    "summonEffectTakeover", // summonEffectTakeover.ts が召喚して引き取るかを必ず聞く（P17-17）
    "spiritTriggerNegate", // spiritTriggerNegate.ts が対象確認後・解決前に疲労させる自分のスピリット（使わない含む）を必ず聞く（F52B-13・BS52-TX03）
    "targetNegateByHandDiscard",
    "targetNegateByExhaust",
    "targetNegateByBraveSwap", // targetNegate.ts が手元と入れ替えるブレイヴ（使わない含む）を対話で必ず聞く（F1012-30・CB12-023）
    "targetNegateByKourin", // targetNegate.ts が手札から《煌臨》するか（使わない含む）を対話で必ず聞く（F0911-18・CB09-064）
    "targetNegateByTegamotoToHand", // targetNegate.ts が手元から戻すカード（使わない含む）を対話で必ず聞く（F47-10・BS47-045）
    "exhaustPreventByPay",
    "coreFloorByPay",
    "vanishSaveByPay",
    "nexusCostMillPay",
    "battleSwapSummon",
    "altSummonFromHand",
    "summonCostHandDiscardPay",
    "fushiFreeByExhaust",
    "kagemushaFreeByExhaust", // kagemusha.ts（stage:"freePay"）が召喚時にネクサスを疲労させて無償召喚するかを必ず聞く（BS32-066）
    "magicNegatePayByNexusGrant",
    "kyoshuAlternativePayGrant", // 【強襲】の支払い方の選択肢として pay の確認に出る（BS43-RV028。ネクサスが無くても選べ、疲労中は選べない）
    "payAssistByExhaust",
    "summonPayByNexusExhaustGrant", // 疲労させるネクサスは召喚アクションで1つずつ指定する（0個でもよい。BS32-047）
    "summonPayOff", // 召喚アクションが破壊する個体を指定したときだけ使う（指定しなければ通常の召喚）
    "trashReturnOnShoraiSummon", // keywords/shorai.ts が「コア1個をトラッシュに置いて手札に戻すか」を必ず聞く（コアが置けなければ聞かない）
    "handDrawStepBonus", // stepTriggers.ts が pay（手札のこのカードの破棄）で解決するので、払うかの確認を必ず通る
    "handStartStepDiscard", // stepTriggers.ts が pay（手札のこのカードの破棄）で解決するので、払うかの確認を必ず通る
    "handSwapWithField", // 手札からのフラッシュ任意起動（C16A-15【換装】cost.voidOneToTarget も起動者が選ぶ）
    "tegamotoLifeDamageGuard", // tegamotoLifeGuard.ts が対話ありで確認を必ず出し、断れる（BS37-049・055・CP03）
    "trashExcludeLifeLossReduce", // tegamotoLifeGuard.ts が対話ありで確認を必ず出し、断れる（F5253-4・BS52-013）
    "beforeOwnLifeDamagedFromHand", // tegamotoLifeGuard.ts が対話ありで確認を必ず出し、断れる（BS38-073）
    "freeMagicOnLifeLoss", // tegamotoLifeGuard.ts が対話ありで確認を必ず出し、断れる（BS41-091）
    "freeMagicOnStepStart", // handFreeSummon.ts が対話ありで確認を必ず出し、断れる（BS46-RV009〜RV012）
    "oracleDeployReplace", // grandwalker/oracle.ts が対話ありで「トラッシュに置かずコア2個を置く／トラッシュに置く／置かない」の3択を必ず出す（BS45-088）
    "lifeDamageDeckMillGuard", // tegamotoLifeGuard.ts がデッキ枚数不足なら聞かず、払えるときだけ確認を必ず出し、断れる（BS35-X04）
    "keywordRevealCostMod", // openedBy.ts（resolveKeywordRevealCostMod）がソウルコアありのときだけ対話で確認を必ず出し、断れる（BSC28-051）
    "targetProtectSummon", // targetProtectSummon.ts が手札から1コスト支払って召喚するかを対話で必ず聞き、召喚成功時だけ耐性を与える（FCB07-11・CB07-050 グラニ）
    "kourin",
    "kourinSoulByHandDiscard", // stackKourin が払い方（通常／手札破棄）と破棄する手札を対話で必ず聞く（BS43-002）
    "summonPrelude", // 召喚前の選択は支払いシートで対象を選んだ時点が確認（0個も選べる。BSC26-018） // 《煌臨》はプレイヤーが手札のカードと煌臨元を選んで実行する操作そのものが支払い確認になる
    "summonTrashCoreToFieldGrant", // トラッシュのコアを置いて払うかは手札の使い方（SummonMode）と支払いシート①でプレイヤーが選ぶ（F5253-29・BS53-029）
])
// cost 欄があるときだけ関門になる kind
const GATE_KINDS_WITH_COST = new Set(["reviveOnDestroy", "activated", "handActivated", "drawDouble", "extraStepAfterAttackStep"]) // drawDouble の cost はドローの直前に「このネクサスを疲労させることで倍にするか」を必ず聞く（drawDiscard.ts。BS24-094）。extraStepAfterAttackStep の cost は PhaseManager.ts の extraStepCostPayable で事前確認・選択後に支払う（C16B-15・CB16-073）
// キーワード（keyword エントリと handKeywordGrant の keyword）
const GATE_KEYWORDS = new Set(["soku", "soulSoku", "resshinsoku", "tensho", "hyoheki", "kyoshu", "shorai", "tsuigeki", "daitsuigeki", "cBreak"]) // shorai・cBreak は発動確認を必ず出す（候補/カウント不足なら聞かない）。tsuigeki・daitsuigeki はプレイヤーが疲労スピリットでアタック宣言したときだけ重疲労する
// 支払いを引数で持つ action の欄
const GATE_PARAMS = ["payCost", "costDestroyOwnSpiritSameCost", "costSkipCoreStep", "costSkipDraw", "thenPay", "afterPay"]

// 確認を出さないのが正しいもの・「ことで」がコストの意味でないもの
const VERIFIED: Record<string, string> = {
    "CB13-053": "1つ目の「召喚することで」はバーストの発動が確認になり、summon（from: burst）の then が召喚できたときだけ続く。2つ目（手札に戻すことで召喚）は pay",
    "P19-17": "「ことで」は onMilledFromDeck の payGrandwalkerCore（PR19-1）。神託で置かれた直後に「コア1個をボイドに置いて手札に加えるか」を対話では必ず聞き、断ればトラッシュに残る（zones/mill.ts）",
    "BS52-X03": "「ことで」は【絶対音速】（flashSummonFromHand payment:normalWithSoulCore）の召喚コストに[ソウルコア]を含める条件で、プレイヤーが手札の使い方と支払いシートで選ぶ（F5253-22・Q8263）",
    "BS54-X06": "「ことで」は flashSummonFromHand の trashExcludeCostMod（0〜4枚トラッシュから除外してコスト-1）で、プレイヤーがフラッシュ召喚の除外選択画面で0〜4枚を選び、払えない選び方は検証で弾いて除外しない（F54C-10・Q8556）",
    "BS54-057": "「ことで」は flashSummonFromHand（payment: returnOwnSpiritToHand）の自分の青1色の転醒後スピリット1体を手札に戻す条件で、プレイヤーが手札の使い方から戻すスピリットを選んで召喚する（F54C-2・Q8536・Q8537）",
    "CB13-031": "1つ目の「ことで」は flashSummonFromHand（payment: freeExhaustOwnNexus）の系統：「母艦」を持つ自分の白のネクサス1つを疲労させる条件で、プレイヤーが手札の使い方から疲労させるネクサスを選んで無償召喚する（C13A-8）。2つ目の「ことで」は then の pay（discard 1）で関門を通る",
    "BS44-X07": "「ことで」は【神技：2】の中。【神技】はまだ作っていない（card-notes.json に未実装と書いてある）。作ったらこの行を消す",
    "BS42-060": "「ことで」は煌臨時・アタック時の moveKourinOrigin（optional:true。トラッシュの天霊を煌臨元カードとして追加するか対話では必ず聞き、断ればブロック不可は付かない）。pay の moveKourinOrigin は煌臨元から動かす形専用で、追加する形は sequence＋if lastMoved で書く",
    "BS31-088": "2つ目の「ことで」は trashSummonGrant（トラッシュからの召喚の付与）で、払うかは summonFromTrash アクションを選んだ時点で決まる（F8。#1138）",
    "BSC20-006": "「ことで」は flashSummonFromTrash（トラッシュにあるカード自身のフラッシュ召喚）で、払うかは summonFromTrash アクションを選んだ時点で決まる（N1。BS31-088 と同じ）",
    "CB15-029": "「ことで」は mainSummonFromTrash（自分のメインステップにこのカード以外のトラッシュのカード7枚を除外して無償召喚する効果）で、払うかは summonFromTrash アクションを選んだ時点で決まる（C15A-9）",
    "CB04-034": "BSC20-006 と同じ（トラッシュにあるカード自身のフラッシュ召喚。こちらは支払いがリザーブだけ）",
    "BSC18-039": "「ことで」は globalConstraint onstageReturnSubstitute で、払う時点で「ネクサスを疲労させて戻したものとして扱う／デッキの下に戻す」を必ず聞く（keywords/onstage.ts）。断れば通常の【オンステージ】",
    "BSC23-X02": "「ことで」は globalConstraint onstageReturnSubstitute（restTarget:subject）で、払う時点で「このスピリットを疲労させて戻したものとして扱う／デッキの下に戻す」を必ず聞く（keywords/onstage.ts）。断れば通常の【オンステージ】",
    "CB05-056": "「ことで」は globalConstraint armorShinkaReturnSubstitute で、払う時点で「D-3を疲労させて手札に戻したものとして扱う／自分のスピリットを手札に戻す」を必ず聞く（keywords/onstage.ts）。断れば通常の【アーマー進化】",
    "GX25": "「ことで」はバースト側（冗談の効果で実装しない）にあり、実装済みのフラッシュ側には無い",
    "BS23-X05": "braveFreeSummonByCoreTrash は召喚時に「コアをトラッシュに置いて無償で召喚するか」を対話では必ず聞く（braveFreeSummon.ts）。断れば通常の召喚",
    "BS23-084": "疲労させるネクサスは召喚アクションで1つずつ指定する（0個でもよい）。指定した時点が確認",
    "BS14-084": "払わないと負けるので自動で払う（2026-10-02 ユーザー決定。COST_MODEL §10）",
    "BS12-075": "「ことで」はマジックの通常コストの支払い手段の言い直し",
    "BS21-052": "burstActivationNegate が破壊する前に任意の対象選択（断れる）を必ず出す。払えないときは聞かない（COST_MODEL §10）",
    "BS22-X03": "【分身】の「置くことで」は置く手順の言い直し。bunshin アクションが0〜N枚の選択（断れる）と1体ずつのコア個数を必ず出す",
    "BS22-024": "BS22-X03 と同じ（【分身】）",
    "BS23-022": "BS22-X03 と同じ（【分身】）",
    "BS23-025": "BS22-X03 と同じ（【分身】）",
    "BS24-024": "BS22-X03 と同じ（【分身】の「置くことで」。【神速】の「ことで」は soku キーワードで関門を通る）",
    "BS24-027": "BS22-X03 と同じ（【分身】）",
    "SJ13-25": "BS22-X03 と同じ（【分身】）",
    "BS17-043": "「ことで」は手札のバースト効果を使う操作（useHandBurstEffect）のコストの支払いそのもので、払うかは操作を選んだ時点で決まる",
    "BS25-020": "BS22-X03 と同じ（【分身】の「置くことで」。bunshin アクションが枚数とコア個数の確認を出す）",
    "BS29-017": "BS22-X03 と同じ（【分身】）",
    "BS33-028": "BS22-X03 と同じ（【分身】）",
    "BS33-030": "BS22-X03 と同じ（【分身】）",
    "BS54-028": "BS22-X03 と同じ（【分身】）",
    "BSC24-024": "BS22-X03 と同じ（【分身】）",
    "CB01-026": "BS22-X03 と同じ（【分身】）",
    "BS25-023": "「重ねることで」は bunshinStack アクションが「重ねますか？」の確認（断れる）を必ず出す。重ねる分身がいなければ聞かない",
    "BS25-069": "uTriggerPlacedCostBonus の payUnderCard は uTrigger.ts の段1.5（placedPay）がヒット判定の前に「下のカード1枚を破棄しますか？」の確認（断れる）を札ごとに出す（Q22593）。下のカードが無ければ聞かない",
    "BS42-095": "nexusDeployByReserveOneCoreForPid はプレイヤーがネクサス配置時に reserveOneCorePay: true を選んだときだけリザーブ1コアをトラッシュに置いて配置する（RuleValidator.validateSetNexus が検証する）",
    "BS43-CP03": "「ことで」は magicFreeGrant の onUse（アタック中にマジックを無償使用することでブロックされない。Q7153）。無償で使うかコストを払って使うかはマジック使用時に必ず聞き、払って使えば onUse は解決しない",
    "SD41-002": "flashSummonFromHand の discardHandCost: 2 はプレイヤーがフラッシュ召喚を選んだときに手札2枚破棄を検証・実行する（summonExtraDiscardPlan / validateTrashSummon）",
    "BSC31-021": "「ことで」は flashSummonFromHand（payment: reserveOnly）の召喚コストと置くコアをリザーブから使う手順の言い直しで、払うかはフラッシュ召喚を選んだ時点で決まる",
    "CB06-X06": "2つ目の「ことで」は Lv2･Lv3 フラッシュの useChangeFree（from: kourinOrigin）。戻す煌臨元カードと発揮する【チェンジ】が同一カードのため pay に分けると選び直しになる。起動可否は payResolve.ts が検証し、対話時は戻すカードを1回だけ選ぶ",
    "BS49-X02": "flashSummonFromHand の requireOtherHandAtLeast: 1 が手札1枚を裏向きで手元に置けるかを召喚前に検証し（Q7853）、召喚を選んだ時点でコストを払って実行する",
    "BS49-019": "burstActivationNegate（excludeOwnTegamotoFaceDown: 2）が破棄できるバーストかつ裏向き手元2枚以上のときだけ任意選択（断れる）を必ず出す（Q7778〜Q7781）",
    "BS48-044": "chooseActionMode が「相手のバースト1つを破棄する／破棄しない」の2択を必ず出し（バーストが無いときはモード1が候補から外れる）、破棄できなかったとき（耐性含む）と破棄しなかったときの両方でブロックされないを解決する（Q7720）",
    "CB16-001": "「見せることで手札に加える」は peekOwnDeckTop（pick + revealToTake: true）が対話では手札に加える（見せる）／加えない（見せずに上か下へ戻す）の選択を必ず出す（C16A-1・Q14544）",
    "CB16-009": "「デッキの下に戻すことで、コストを支払わずに召喚する」は freeSummonFromHand（event: ownLifeLost, cost.trashToDeckBottom）が対話では召喚するか＋戻す3枚の選択を必ず出し、トラッシュに3枚無ければ候補に出ない（C16A-5・Q14557）",
}

function countGates(node: unknown): number {
    if (Array.isArray(node)) return node.reduce((n: number, x) => n + countGates(x), 0)
    if (!node || typeof node !== "object") return 0
    const obj = node as Record<string, unknown>
    let n = 0
    if (typeof obj["type"] === "string" && GATE_TYPES.has(obj["type"])) n++
    // moveCards の pay（コストを支払う召喚・使用、フィールドのコアだけで払う配置。pay:"free" は無償召喚なので関門ではない）
    if (obj["type"] === "moveCards" && (obj["pay"] === "cost" || obj["pay"] === "fieldCoresOnly")) n++
    // resetSelfBurst の pay（F45-16・BS45-042：askCostPay が支払い確認を必ず出す）
    if (obj["type"] === "resetSelfBurst" && obj["pay"] !== undefined && obj["pay"] !== "free") n++
    // globalConstraint bounceRedirect の cost（bounceRedirectChoice が確認を必ず出す）
    if (obj["type"] === "bounceRedirect" && obj["cost"] !== undefined) n++
    if (typeof obj["kind"] === "string") {
        if (GATE_KINDS.has(obj["kind"])) n++
        if (GATE_KINDS_WITH_COST.has(obj["kind"]) && obj["cost"] !== undefined) n++
        // summonConditionIgnore の requiresSoulCorePayment（BS34 側近衆6種）は召喚支払い時の soulCorePaymentError を必ず通る
        if (obj["kind"] === "summonConditionIgnore" && obj["requiresSoulCorePayment"] === true) n++
        // summonConditionIgnore の exhaustSelf（SD36-005）は、条件を満たさない召喚を選んだ時点で発生源の疲労が決まる（候補が複数なら先頭を使う簡略化）
        if (obj["kind"] === "summonConditionIgnore" && obj["exhaustSelf"] === true) n++
        // freeSummonFromHand の returnAttackerAsCost（BS34-XX02-1）や opponentKourinEffectResolved（BS45-040-1）・opponentExtraTurn（BS48-040-1）は確認待ちで断れる
        if (obj["kind"] === "freeSummonFromHand" && (obj["returnAttackerAsCost"] === true || obj["event"] === "opponentKourinEffectResolved" || obj["event"] === "opponentExtraTurn")) n++
        // trashReturnAtStep の then（BS39-073-1）・cost（BS44-CP03-1）は stepTriggers.ts が pay で解決する
        if (obj["kind"] === "trashReturnAtStep" && (obj["then"] !== undefined || obj["cost"] !== undefined)) n++
        // kourinOntoGrant の onto:"fieldMagic"（requireReserveCore:true。F3435-11 BSC34-X05）や
        // onto:"ownAllNormalCorePay"（F0911-2 CB09-006/010）は、選択手順・専用ボタンが関門になる
        if (obj["kind"] === "kourinOntoGrant") {
            const grant = obj["grant"] as Record<string, unknown> | undefined
            if (grant?.["onto"] === "fieldMagic" && grant?.["requireReserveCore"] === true) n++
            if (grant?.["onto"] === "ownAllNormalCorePay") n++
        }
        // kourin の altPayLifeToVoid（F1012-16 CB10-048）は、handUsageOptions が専用の「煌臨(ライフ)」ボタン（payLifeToVoid:true）を出すため関門を通る
        if (obj["kind"] === "kourin" && obj["altPayLifeToVoid"] !== undefined) n++
        // burst の flashActivate（G51-4・BS51-027）は、セット中バーストの「発動する」ボタンを押した時点で
        // コスト支払いが決まる（押さなければ払わない）ので関門を通る
        if (obj["kind"] === "burst" && obj["flashActivate"] !== undefined) n++
    }
    if (typeof obj["keyword"] === "string" && GATE_KEYWORDS.has(obj["keyword"])) n++
    for (const k of GATE_PARAMS) if (obj[k] !== undefined) n++
    // removeCores.repeatByGrandwalkerPay（C-19）：払える個数が1以上なら支払い個数の宣言（0個含む）を対話で必ず聞く
    if (obj["type"] === "removeCores" && obj["repeatByGrandwalkerPay"] !== undefined) n++
    // filter の keyword は絞り込みの条件であって、キーワード能力の宣言ではない（SD02-010 のオーラの filter.keyword を関門に数えていた）
    for (const [k, v] of Object.entries(obj)) if (k !== "filter") n += countGates(v)
    return n
}

export function checkPayGates(card: CardData, add: (cardId: string, message: string) => void): void {
    const clauses = (card.effect?.match(/ことで/g) ?? []).length
    if (clauses === 0 || VERIFIED[card.cardId] !== undefined) return
    // 《転醒》の pay（1コスト支払う／トラッシュの導魔を除外する等）も転醒の確認関門を通る
    const rebirthGates = card.rebirth?.filter((r) => r.pay !== null).length ?? 0
    const gates = countGates(card.effects) + rebirthGates
    if (gates < clauses) {
        add(card.cardId, `効果文の「ことで」${clauses}か所に対し、確認関門を通る器が${gates}つしかない（pay か関門を持つ器で書く。正しい例外なら scripts/payGateCheck.ts の VERIFIED に理由つきで足す）`)
    }
}
