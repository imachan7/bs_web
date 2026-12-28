// smoke パート2157（BS49 u06b：F49-7 デッキ除外でも働く onMilledFromDeck＋フィールド配置・F49-13 期間つきアタックステップ終了禁止・BS49-035・BS49-RV009〜RV013）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { excludeFromDeckCards, millDeck, placeDeckTopToTrash } from "../../server/src/logic/zones/mill"
import { attackStepEndBlockedByEffect } from "../../shared/rules/attackStepGate"
import { clearBattle } from "../../server/src/logic/GameState"

const KUWAGADARA = "BS49-035" // 凹騎士クワガダラ（緑・スピリット・コスト5・系統：殻人）
const FORCE_DRAW = "BS49-RV009" // フォースドロー（赤・マジック・コスト4・フィールド）
const STRANGLE = "BS49-RV010" // ストラングルフォッグ（紫・マジック・コスト4・フィールド）
const INSECT_AURA = "BS49-RV011" // インセクトオーラ（緑・マジック・コスト3・フィールド）
const MOBIUS = "BS49-RV012" // メビウスリング（白・マジック・コスト4・フィールド）
const RED_VOICE = "BS49-RV013" // レッドボイス（青・マジック・コスト3・フィールド）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-104" // ネクサス（紫）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（創界神ネクサス）
const GREY_SWORD = "CB02-069" // グレイソード（既存の onMilledFromDeck・alsoOnExclude なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KUWAGADARA).name === "凹騎士クワガダラ" && getCard(KUWAGADARA).type === "spirit", "BS49-035 は凹騎士クワガダラ")
    assert(getCard(FORCE_DRAW).name === "フォースドロー" && getCard(FORCE_DRAW).type === "magic", "BS49-RV009 はフォースドロー")
    assert(getCard(STRANGLE).name === "ストラングルフォッグ" && getCard(STRANGLE).type === "magic", "BS49-RV010 はストラングルフォッグ")
    assert(getCard(INSECT_AURA).name === "インセクトオーラ" && getCard(INSECT_AURA).type === "magic", "BS49-RV011 はインセクトオーラ")
    assert(getCard(MOBIUS).name === "メビウスリング" && getCard(MOBIUS).type === "magic", "BS49-RV012 はメビウスリング")
    assert(getCard(RED_VOICE).name === "レッドボイス" && getCard(RED_VOICE).type === "magic", "BS49-RV013 はレッドボイス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 はロクケラトプス")
    assert(getCard(NEXUS).type === "nexus", "BS01-104 はネクサス")
    assert(getCard(GW_APOLLO).name === "創界神アポローン" && getCard(GW_APOLLO).nexusKind === "grandwalker", "BS44-X07 は創界神アポローン")
    assert(getCard(GREY_SWORD).name === "グレイソード", "CB02-069 はグレイソード")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F49-7: 相手効果のデッキ破棄でトラッシュに行かずフィールドに置く（同時破棄でも他カードは破棄される） ===")
{
    const s = game("f49-7-mill")
    s.players.p1.deck = [FORCE_DRAW, VANILLA, STRANGLE, VANILLA]
    const milled = millDeck(s, "p1", 3, "p2", { sourceType: "spirit" })
    assert(milled === 1, "フィールドに置かれた2枚は破棄枚数に数えず、通常カード1枚のみ破棄")
    assert(s.players.p1.field.magics.map((m) => m.cardId).join(",") === `${FORCE_DRAW},${STRANGLE}`, "フォースドローとストラングルフォッグがフィールドに置かれた")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === VANILLA, "トラッシュには通常カードのみ")
}

console.log("=== 2. F49-7: 相手効果のデッキ除外（moveCards）で除外されずフィールドに置く ===")
{
    const s = game("f49-7-exclude-move")
    s.players.p1.deck = [INSECT_AURA, VANILLA, VANILLA]
    resolveAction(s, "p2", null, { type: "moveCards", from: "deck", side: "opponent", dest: "excluded", count: 2 })
    assert(s.players.p1.field.magics.some((m) => m.cardId === INSECT_AURA), "インセクトオーラが除外されずフィールドに置かれた")
    assert(s.players.p1.excludedCards.length === 1 && s.players.p1.excludedCards[0] === VANILLA, "通常カードのみ除外された")
}

console.log("=== 3. F49-7: 相手効果のデッキ破棄→除外変換（deckMillToExclude）でもフィールドに置く ===")
{
    const s = game("f49-7-exclude-convert")
    const src = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, {
        type: "timedEffect",
        duration: "turn",
        side: "own",
        content: [{ type: "playerRule", rule: { type: "deckMillToExclude", sourceFilter: { cardType: "spirit", family: ["地竜"] } } }],
    })
    s.players.p1.deck = [MOBIUS, RED_VOICE, VANILLA]
    millDeck(s, "p1", 3, "p2", { sourceType: "spirit", sourceInstanceId: src.instanceId, sourceCardId: VANILLA })
    assert(s.players.p1.field.magics.map((m) => m.cardId).join(",") === `${MOBIUS},${RED_VOICE}`, "メビウスリングとレッドボイスがフィールドに置かれた")
    assert(s.players.p1.excludedCards.length === 1 && s.players.p1.excludedCards[0] === VANILLA, "通常カードのみ除外された")
}

console.log("=== 4. F49-7 動かない場面: 自分の効果・既存 onMilledFromDeck の除外・Uトリガー/神託 ===")
{
    const s = game("f49-7-negative")
    // 自分の効果による破棄
    s.players.p1.deck = [FORCE_DRAW, VANILLA]
    millDeck(s, "p1", 1, "p1", { sourceType: "magic" })
    assert(s.players.p1.field.magics.length === 0 && s.players.p1.trashCards.includes(FORCE_DRAW), "自分の効果のデッキ破棄ではフィールドに置かれない")

    // 自分の効果による除外
    s.players.p1.deck = [STRANGLE, VANILLA]
    excludeFromDeckCards(s, "p1", s.players.p1.deck.splice(0, 1), false)
    assert(s.players.p1.field.magics.length === 0 && s.players.p1.excludedCards.includes(STRANGLE), "自分の効果のデッキ除外ではフィールドに置かれない")

    // 既存の onMilledFromDeck（alsoOnExclude なし）は相手の効果の除外で働き始めない
    s.players.p1.deck = [GREY_SWORD, VANILLA]
    resolveAction(s, "p2", null, { type: "moveCards", from: "deck", side: "opponent", dest: "excluded", count: 1 })
    assert(!s.players.p1.hand.includes(GREY_SWORD) && s.players.p1.excludedCards.includes(GREY_SWORD), "既存のグレイソードはデッキ除外では手札に加わらない")

    // 【Uトリガー】/《神託》（placeDeckTopToTrash）は破棄/除外ではない
    s.players.p1.deck = [INSECT_AURA, VANILLA]
    placeDeckTopToTrash(s, "p1", 1)
    assert(s.players.p1.field.magics.length === 0 && s.players.p1.trashCards.includes(INSECT_AURA), "placeDeckTopToTrash（Uトリガー/神託）ではフィールドに置かれない")
}

console.log("=== 5. BS49-035 凹騎士クワガダラ: e1 破壊/消滅/バウンス残存＋任意辞退＋対象外 ===")
{
    // 破壊でコア+2して疲労残存
    const s1 = game("035-destroy")
    const kuwa = putSpirit(s1, "p1", KUWAGADARA, 1)
    resolveAction(s1, "p2", null, { type: "destroy", count: 1 })
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === kuwa.instanceId), "相手効果破壊でフィールドに残る")
    assert(kuwa.cores === 3 && kuwa.isRested, "ボイドからコア2個置かれ（1→3）、疲労状態になる")

    // 消滅でコア+2して疲労残存（Q7796）
    const s2 = game("035-vanish")
    const kuwa2 = putSpirit(s2, "p1", KUWAGADARA, 1)
    resolveAction(s2, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === kuwa2.instanceId), "相手効果消滅でもフィールドに残る")
    assert(kuwa2.cores === 2 && kuwa2.isRested, "ボイドからコア2個置かれ（0→2）、疲労状態になる")

    // バウンスでコア+2して疲労残存
    const s3 = game("035-bounce")
    const kuwa3 = putSpirit(s3, "p1", KUWAGADARA, 1)
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === kuwa3.instanceId), "相手効果バウンスでもフィールドに残る")
    assert(kuwa3.cores === 3 && kuwa3.isRested, "バウンス時もコア2個置かれ、疲労状態になる")

    // 任意を断る（対話あり）
    const s4 = game("035-decline", true)
    const kuwa4 = putSpirit(s4, "p1", KUWAGADARA, 1)
    resolveAction(s4, "p2", null, { type: "destroy", count: 1 })
    assert(s4.pendingChoice !== null, "対話ありでは残すかの確認が出る")
    handleAction(s4, "p1", { type: "resolveChoice" })
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === kuwa4.instanceId), "断ればトラッシュへ行く")
    assert(s4.players.p1.trashCards.includes(KUWAGADARA), "断ったクワガダラはトラッシュにある")

    // 対象外のスピリットには働かない
    const s5 = game("035-other")
    putSpirit(s5, "p1", KUWAGADARA, 1)
    const other = putSpirit(s5, "p1", VANILLA, 1)
    resolveAction(s5, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 1 } } })
    assert(!s5.players.p1.field.spirits.some((x) => x.instanceId === other.instanceId), "対象外スピリットは残らない")
}

console.log("=== 6. BS49-035 凹騎士クワガダラ: e2 Lv2 アタック時ターン中アタックステップ終了禁止／Lv1 は不可 ===")
{
    // Lv2 でアタック
    const s1 = game("035-e2-lv2")
    s1.phase = "attack"
    const kuwa = putSpirit(s1, "p1", KUWAGADARA, 3) // Lv2 (3コア)
    handleAction(s1, "p1", { type: "attack", instanceId: kuwa.instanceId })
    assert(attackStepEndBlockedByEffect(s1, "p2") === true, "Lv2 アタック後、相手は効果でアタックステップを終了できない")
    assert(attackStepEndBlockedByEffect(s1, "p1") === false, "自分の効果によるアタックステップ終了は止められない")

    // Lv1 でアタック（不発）
    const s2 = game("035-e2-lv1")
    s2.phase = "attack"
    const kuwa1 = putSpirit(s2, "p1", KUWAGADARA, 1) // Lv1 (1コア)
    handleAction(s2, "p1", { type: "attack", instanceId: kuwa1.instanceId })
    assert(attackStepEndBlockedByEffect(s2, "p2") === false, "Lv1 アタックではアタックステップ終了禁止が発揮しない")
}

console.log("=== 7. BS49-RV009 フォースドロー: メイン使用→手札4枚までドロー＋フィールド配置＋お互いのデッキ破棄禁止 ===")
{
    const s = game("rv009")
    s.phase = "main"
    s.players.p1.hand = [FORCE_DRAW, VANILLA]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.length === 4, "手札が4枚になるまでドローした")
    assert(s.players.p1.field.magics.some((m) => m.cardId === FORCE_DRAW), "使用後フィールドに置かれた")
    assert(!s.players.p1.trashCards.includes(FORCE_DRAW), "トラッシュには行かない")

    // フィールドにある間はお互いのデッキ破棄が止まる
    assert(millDeck(s, "p1", 3, "p2", { sourceType: "spirit" }) === 0, "相手のデッキ破棄が止まる")
    assert(millDeck(s, "p1", 3, "p1", { sourceType: "magic" }) === 0, "自分のデッキ破棄も止まる（Q25659）")
    assert(millDeck(s, "p2", 3, "p1", { sourceType: "spirit" }) === 0, "相手のデッキへの自分の破棄も止まる")
    // Uトリガー/神託は通る（Q25659）
    assert(placeDeckTopToTrash(s, "p1", 2).length === 2, "placeDeckTopToTrash（Uトリガー/神託）は止まらない")

    // 既に手札が4枚以上なら0枚ドローでフィールドに置く
    const s2 = game("rv009-full")
    s2.phase = "main"
    s2.players.p1.hand = [FORCE_DRAW, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s2.players.p1.hand.length === 4, "使用後4枚のままドロー0")
    assert(s2.players.p1.field.magics.some((m) => m.cardId === FORCE_DRAW), "0枚ドローでもフィールドに置かれた")
}

console.log("=== 8. BS49-RV010 ストラングルフォッグ: フラッシュ1コア除去＋コア差3以上で3コアボイド＋創界神コア除外（Q25661） ===")
{
    // 成立：相手の方が3個以上多い（p1: life 5 + reserve 4 = 9、p2: life 5 + spirit 2 + reserve 5 = 12 → 差3）
    const s1 = game("rv010-hit")
    s1.phase = "main"
    s1.players.p1.life = 5
    s1.players.p1.reserve = 4 // 使用コスト4でトラッシュ4、合計は 5 + 4 = 9
    s1.players.p2.life = 5
    s1.players.p2.reserve = 5
    const oppSp = putSpirit(s1, "p2", VANILLA, 2)
    s1.players.p1.hand = [STRANGLE]
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s1.players.p1.field.magics.some((m) => m.cardId === STRANGLE), "ストラングルフォッグがフィールドに置かれた")
    const p2TotalAfter = s1.players.p2.life + s1.players.p2.reserve + s1.players.p2.trashCores + s1.players.p2.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(p2TotalAfter === 9, `コア差3以上で相手コア3個がボイドへ送られた（12→${p2TotalAfter}）`)
    assert(oppSp.cores <= 1, "最初にスピリットから1個リザーブへ置かれた")

    // 不成立：創界神にコア5個あるが、通常コアの差は2（p1: 9、p2: 11＋創界神5）（Q25661）
    const s2 = game("rv010-gw")
    s2.phase = "main"
    s2.players.p1.life = 5
    s2.players.p1.reserve = 4
    s2.players.p2.life = 5
    s2.players.p2.reserve = 4
    putSpirit(s2, "p2", VANILLA, 2)
    putNexus(s2, "p2", GW_APOLLO, 5)
    s2.players.p1.hand = [STRANGLE]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    const p2NormalAfter = s2.players.p2.life + s2.players.p2.reserve + s2.players.p2.trashCores + s2.players.p2.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(p2NormalAfter === 11, `創界神コアを数えないため差2でボイド送り不発（11→${p2NormalAfter}）`)
    assert(s2.players.p1.field.magics.some((m) => m.cardId === STRANGLE), "ボイド送り不発でもフィールドに置かれた")
    assert(millDeck(s2, "p1", 2, "p2", { sourceType: "spirit" }) === 0, "フィールド配置後はデッキ破棄禁止")
}

console.log("=== 9. BS49-RV011 インセクトオーラ: メイン貸与＋殻人アタックでコア+1＆バトル中終了禁止（離脱後も有効・対象外・次ターン不発） ===")
{
    const s = game("rv011")
    s.phase = "main"
    const kuwa = putSpirit(s, "p1", KUWAGADARA, 1) // 殻人・Lv1（自身の e2 は不発）
    const nonMatch = putSpirit(s, "p1", VANILLA, 1) // 地竜（対象外）
    s.players.p1.hand = [INSECT_AURA]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.magics.some((m) => m.cardId === INSECT_AURA), "インセクトオーラがフィールドに置かれた")
    assert(millDeck(s, "p1", 2, "p2", { sourceType: "spirit" }) === 0, "フィールド配置後はデッキ破棄禁止")

    // 対象系統（殻人）がアタック → コア+1＋バトル中終了禁止
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kuwa.instanceId })
    assert(kuwa.cores === 2, `殻人スピリットのアタックでボイドからコア+1（1→${kuwa.cores}）`)
    assert(attackStepEndBlockedByEffect(s, "p2") === true, "そのバトルの間、相手は効果でアタックステップを終了できない")

    // Q25664: バトル中にアタッカーが場を離れても、そのバトル中は有効
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== kuwa.instanceId)
    refreshLevelAsOverrides(s)
    assert(attackStepEndBlockedByEffect(s, "p2") === true, "アタッカーが場を離れてもそのバトルの間は終了禁止が有効（Q25664）")

    // バトル終了で解除される
    clearBattle(s)
    assert(attackStepEndBlockedByEffect(s, "p2") === false, "バトル終了後は終了禁止が切れる")

    // 対象外系統（地竜）がアタック → 不発
    handleAction(s, "p1", { type: "attack", instanceId: nonMatch.instanceId })
    assert(nonMatch.cores === 1, "対象外系統のアタックではコアは増えない")
    assert(attackStepEndBlockedByEffect(s, "p2") === false, "対象外系統のアタックでは終了禁止は付かない")
    clearBattle(s)

    // 次の自分のターン：フィールドにインセクトオーラは残るが lentOnly なのでアタック時付与は不発
    endTurn(s)
    endTurn(s)
    const kuwaNext = putSpirit(s, "p1", KUWAGADARA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kuwaNext.instanceId })
    assert(kuwaNext.cores === 1, "次のターンはインセクトオーラのコア+1が発揮しない")
    assert(attackStepEndBlockedByEffect(s, "p2") === false, "次のターンは終了禁止が発揮しない")
    assert(millDeck(s, "p1", 2, "p2", { sourceType: "spirit" }) === 0, "次のターンもフィールド効果のデッキ破棄禁止は有効")
}

console.log("=== 10. BS49-RV012 メビウスリング: フラッシュ2モード選択＋ネクサス不在時不発＋フィールド配置 ===")
{
    // モード1：相手スピリット1体を手札に戻す（対話あり）
    const s1 = game("rv012-mode1", true)
    s1.phase = "main"
    const oppSp = putSpirit(s1, "p2", VANILLA, 1)
    putNexus(s1, "p2", NEXUS, 1)
    s1.players.p1.hand = [MOBIUS]
    handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s1.pendingChoice !== null && s1.pendingChoice.kind === "option", "モード選択が出る")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "モード1で相手スピリットを手札に戻した")
    assert(s1.players.p2.hand.includes(VANILLA), "相手の手札に戻った")
    assert(s1.players.p1.field.magics.some((m) => m.cardId === MOBIUS), "メビウスリングがフィールドに置かれた")

    // モード2：相手ネクサス1つをデッキ下に戻すことで、ボイドからコア1個を自分トラッシュへ（対話あり）
    const s2 = game("rv012-mode2", true)
    s2.phase = "main"
    putSpirit(s2, "p2", VANILLA, 1)
    const oppNx = putNexus(s2, "p2", NEXUS, 1)
    s2.players.p1.hand = [MOBIUS]
    const trashBefore = s2.players.p1.trashCores
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    const trashAfterCost = s2.players.p1.trashCores
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option", "モード選択が出る")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
    assert(!s2.players.p2.field.nexuses.some((x) => x.instanceId === oppNx.instanceId), "モード2で相手ネクサスをデッキ下へ戻した")
    assert(s2.players.p2.deck[s2.players.p2.deck.length - 1] === NEXUS, "相手デッキの一番下にある")
    assert(s2.players.p1.trashCores === trashAfterCost + 1 && trashAfterCost >= trashBefore, "ボイドからコア1個が自分トラッシュに置かれた")
    assert(s2.players.p1.field.magics.some((m) => m.cardId === MOBIUS), "メビウスリングがフィールドに置かれた")
    assert(millDeck(s2, "p1", 2, "p2", { sourceType: "spirit" }) === 0, "フィールド配置後はデッキ破棄禁止")

    // モード2 動かない：相手ネクサス無し→コア増えない
    const s3 = game("rv012-nonexus", true)
    s3.phase = "main"
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [MOBIUS]
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    const trashAfterCost3 = s3.players.p1.trashCores
    handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! })
    assert(s3.players.p1.trashCores === trashAfterCost3, "相手ネクサスを戻せなければコアは増えない")
    assert(s3.players.p1.field.magics.some((m) => m.cardId === MOBIUS), "コスト不成立でもフィールドに置かれた")
}

console.log("=== 11. BS49-RV013 レッドボイス: フラッシュでアンブロのみ全破壊＋フィールド配置＋ターン合計ライフ上限1 ===")
{
    const s = game("rv013")
    s.phase = "main"
    const unb = putSpirit(s, "p2", VANILLA, 1)
    const normal = putSpirit(s, "p2", VANILLA, 1)
    // unb にだけ「ブロックされない」を付与
    resolveAction(s, "p2", unb, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "unblockable" }] })
    s.players.p1.hand = [RED_VOICE]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === unb.instanceId), "「ブロックされない」相手スピリットは破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === normal.instanceId), "通常スピリットは破壊されない")
    assert(s.players.p1.field.magics.some((m) => m.cardId === RED_VOICE), "レッドボイスがフィールドに置かれた")
    assert(millDeck(s, "p1", 2, "p2", { sourceType: "spirit" }) === 0, "フィールド配置後はデッキ破棄禁止")

    // フィールド効果：アンブロ相手2体からターン合計1しか減らされない（通常スピリットからは減る）
    s.turnPlayer = "p2"
    const unb1 = putSpirit(s, "p2", VANILLA, 1)
    const unb2 = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", unb1, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "unblockable" }] })
    resolveAction(s, "p2", unb2, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "unblockable" }] })
    s.players.p1.life = 5
    s.battle = { attackerInstanceId: unb1.instanceId, blockerInstanceId: null, directed: false }
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 4, `アンブロ1体目から1しか減らない（5→${s.players.p1.life}）`)
    s.battle = { attackerInstanceId: unb2.instanceId, blockerInstanceId: null, directed: false }
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 4, `同じターンのアンブロ2体目からは0しか減らない（合計1上限：${s.players.p1.life}）`)
    // 通常スピリットからは減る
    s.battle = { attackerInstanceId: normal.instanceId, blockerInstanceId: null, directed: false }
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 3, `通常スピリットからは通常通り減る（4→${s.players.p1.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2157）")
