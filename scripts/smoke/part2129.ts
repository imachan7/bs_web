// smoke パート2129（BS48-059・BS48-061・BS49-046・BS49-RV004 と離脱系部品 F48-17/F48-18/F49-16/F49-18）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction as engineResolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

function resolveAction(s: GameState, pid: PlayerId, action: Parameters<typeof engineResolveAction>[3]): void {
    engineResolveAction(s, pid, null, action)
}

const ASTERION = "BS48-059" // 神海牛王アステリオン（青・スピリット・コスト3・神海）
const IKKAKURISU = "BS48-061" // 神海賊船長イッカクリス（青・スピリット・コスト5・神海・異合）
const RIG_GANNA = "BS49-046" // クリシュナーガ・リグ・ガンナ（白・スピリット・コスト5・甲竜）
const BUMBLE_B = "BS49-RV004" // 蜂人バンブル・B（緑・スピリット・コスト3・殻人）

const VANILLA_1 = "BS01-002" // ロクケラトプス（赤・コスト1）
const COST2 = "BS01-003" // テラノセイバー（赤・コスト2）
const COST4 = "BS01-012" // トライソードン（赤・コスト4）
const COST5 = "BS01-016" // スケルトン・ジョウ（赤・コスト5）
const DAPHNE = "BS46-072" // 神海賊キャプテン・ダフネ（青・コスト6・異合）
const KEPRI = "BS46-056" // 太陽の守護蟲ケプリ（黄・コスト2・想獣・離れるとき残る）
const SATRAE = "BS49-039" // クリシュナーガ・サトラェ（白・コスト3・甲竜）
const HYPERION = "PX18-01" // 崩龍神ドラグ・ヒュペリオン（赤・コスト7・onLeaveField）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ASTERION).name === "神海牛王アステリオン" && getCard(ASTERION).cost === 3, "BS48-059確認")
    assert(getCard(IKKAKURISU).name === "神海賊船長イッカクリス" && getCard(IKKAKURISU).cost === 5, "BS48-061確認")
    assert(getCard(RIG_GANNA).name === "クリシュナーガ・リグ・ガンナ" && getCard(RIG_GANNA).cost === 5, "BS49-046確認")
    assert(getCard(BUMBLE_B).name === "蜂人バンブル・B" && getCard(BUMBLE_B).cost === 3, "BS49-RV004確認")
    assert(getCard(DAPHNE).cost === 6 && getCard(DAPHNE).family.includes("異合"), "BS46-072はコスト6異合")
    assert(getCard(KEPRI).cost === 2 && getCard(KEPRI).family.includes("想獣"), "BS46-056はコスト2想獣")
    assert(getCard(SATRAE).cost === 3 && getCard(SATRAE).family.includes("甲竜"), "BS49-039は甲竜")
    assert(getCard(HYPERION).cost === 7 && getCard(HYPERION).type === "spirit", "PX18-01はスピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_1)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle && !s.pendingChoice) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じられない: ${err}`)
    }
}

console.log("=== 1. F48-17 / BS48-059-e1: バウンス残存後のthen実行（自動・対話・断る・破壊） ===")
{
    // 1a. 自動モードで相手効果バウンス → 疲労残存＋相手デッキ1枚破棄
    const s = game("f48-17-auto-return")
    const ast = put(s, "p1", ASTERION, 1)
    const p2DeckBefore = s.players.p2.deck.length
    resolveAction(s, "p2", { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.some(x => x.instanceId === ast.instanceId), "バウンスで残る")
    assert(ast.isRested === true, "疲労状態で残る")
    assert(s.players.p2.deck.length === p2DeckBefore - 1, "残った後に相手デッキ上1枚破棄")

    // 1b. 対話モードで「フィールドに残る」を選択 → 疲労残存＋相手デッキ1枚破棄
    const s2 = game("f48-17-interactive-stay", true)
    const ast2 = put(s2, "p1", ASTERION, 1)
    const p2DeckBefore2 = s2.players.p2.deck.length
    resolveAction(s2, "p2", { type: "return", to: "hand", count: 1 })
    assert(s2.pendingChoice?.kind === "option", "残るかの選択が出る")
    const stayErr = handleAction(s2, "p1", { type: "resolveChoice", option: "フィールドに残る" })
    assert(stayErr === null && s2.pendingChoice === null, `選択完了: ${stayErr}`)
    assert(s2.players.p1.field.spirits.some(x => x.instanceId === ast2.instanceId) && ast2.isRested, "選択で疲労残存")
    assert(s2.players.p2.deck.length === p2DeckBefore2 - 1, "対話残存後も相手デッキ1枚破棄")

    // 1c. 対話モードで「残らない」を選択 → 手札に戻り破棄しない
    const s3 = game("f48-17-interactive-decline", true)
    const ast3 = put(s3, "p1", ASTERION, 1)
    const p2DeckBefore3 = s3.players.p2.deck.length
    resolveAction(s3, "p2", { type: "return", to: "hand", count: 1 })
    assert(s3.pendingChoice?.kind === "option", "断る用：選択が出る")
    const decErr = handleAction(s3, "p1", { type: "resolveChoice", option: "残らない" })
    assert(decErr === null, `断る選択完了: ${decErr}`)
    assert(!s3.players.p1.field.spirits.some(x => x.instanceId === ast3.instanceId), "断れば手札に戻る")
    assert(s3.players.p1.hand.includes(ASTERION), "手札に加わっている")
    assert(s3.players.p2.deck.length === p2DeckBefore3, "残らなければ破棄しない")

    // 1d. 相手効果による破壊 → 疲労残存＋相手デッキ1枚破棄
    const s4 = game("f48-17-destroy")
    const ast4 = put(s4, "p1", ASTERION, 1)
    const p2DeckBefore4 = s4.players.p2.deck.length
    resolveAction(s4, "p2", { type: "destroy", count: 1 })
    assert(s4.players.p1.field.spirits.some(x => x.instanceId === ast4.instanceId) && ast4.isRested, "破壊でも疲労残存")
    assert(s4.players.p2.deck.length === p2DeckBefore4 - 1, "破壊残存でも相手デッキ1枚破棄")
}

console.log("=== 2. F48-17 / BS48-059-e1 不成立（名前不一致・コスト超過・消滅） ===")
{
    // 2a. 「神海」を含まないコスト1は残らない
    const s = game("f48-17-no-name")
    put(s, "p1", ASTERION, 1)
    const v = put(s, "p1", VANILLA_1, 1)
    const p2DeckBefore = s.players.p2.deck.length
    resolveAction(s, "p2", { type: "return", to: "hand", count: 1, filter: { cost: { max: 1 } } })
    assert(!s.players.p1.field.spirits.some(x => x.instanceId === v.instanceId), "神海以外は残らない")
    assert(s.players.p2.deck.length === p2DeckBefore, "残らなければ破棄しない")

    // 2b. 「神海」を含むがコスト5（BS48-061）は残らない
    const s2 = game("f48-17-cost-over")
    put(s2, "p1", ASTERION, 1)
    const ikk = put(s2, "p1", IKKAKURISU, 1)
    const p2DeckBefore2 = s2.players.p2.deck.length
    resolveAction(s2, "p2", { type: "return", to: "hand", count: 1, filter: { cost: { min: 4 } } })
    assert(!s2.players.p1.field.spirits.some(x => x.instanceId === ikk.instanceId), "コスト4以上の神海は残らない")
    assert(s2.players.p2.deck.length === p2DeckBefore2, "コスト超過時は破棄しない")

    // 2c. 消滅（Q7730）は残れず破棄もしない
    const s3 = game("f48-17-vanish")
    const ast3 = put(s3, "p1", ASTERION, 1)
    const p2DeckBefore3 = s3.players.p2.deck.length
    resolveAction(s3, "p2", { type: "removeCores", from: ["field"], count: 1, to: "reserve", filter: { kinds: ["spirit"] } })
    assert(!s3.players.p1.field.spirits.some(x => x.instanceId === ast3.instanceId), "消滅では残らない")
    assert(s3.players.p2.deck.length === p2DeckBefore3, "消滅では破棄しない")
}

console.log("=== 3. BS48-059-e2: Lv3アタック時 2枚破棄＋シンボル0 / Lv2は不発 ===")
{
    const s = game("bs48-059-e2-lv3")
    const ast = put(s, "p1", ASTERION, 4) // Lv3
    const p2DeckBefore = s.players.p2.deck.length
    const p2LifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ast.instanceId })
    closeFlash(s)
    const tErr = handleAction(s, "p2", { type: "takeLife" })
    assert(tErr === null, `Lv3 takeLife成功: ${tErr}`)
    assert(s.players.p2.deck.length === p2DeckBefore - 2, "Lv3アタック時2枚破棄")
    assert(s.players.p2.life === p2LifeBefore, "シンボル0なのでライフが減らない")

    const s2 = game("bs48-059-e2-lv2")
    const ast2 = put(s2, "p1", ASTERION, 2) // Lv2
    const p2DeckBefore2 = s2.players.p2.deck.length
    const p2LifeBefore2 = s2.players.p2.life
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ast2.instanceId })
    closeFlash(s2)
    const tErr2 = handleAction(s2, "p2", { type: "takeLife" })
    assert(tErr2 === null, `Lv2 takeLife成功: ${tErr2}`)
    assert(s2.players.p2.deck.length === p2DeckBefore2, "Lv2では破棄しない")
    assert(s2.players.p2.life === p2LifeBefore2 - 1, "Lv2ではシンボル1でライフ1減る")
}

console.log("=== 4. F48-18 / BS48-061: e1(アタック時) / e2(招雷) / e3(自ターン耐性) ===")
{
    // 4a. e1 Lv1アタック時 3枚破棄＋シンボル0 / e2 Lv1は招雷不発
    const s = game("bs48-061-lv1")
    const ikk = put(s, "p1", IKKAKURISU, 1) // Lv1
    s.players.p1.hand = [DAPHNE]
    const p2DeckBefore = s.players.p2.deck.length
    const p2LifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ikk.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.deck.length === p2DeckBefore - 3, "BS48-061-e1: 3枚破棄")
    assert(s.players.p2.life === p2LifeBefore, "BS48-061-e1: シンボル0でライフ減らない")
    assert(s.players.p1.field.spirits.some(x => x.cardId === IKKAKURISU), "Lv1では招雷不発")
    assert(!s.players.p1.field.spirits.some(x => x.cardId === DAPHNE), "Lv1ではダフネ未召喚")

    // 4b. e2 Lv2アタック時 バトル終了時に招雷でコスト6異合（ダフネ）を召喚
    const s2 = game("bs48-061-e2-shorai")
    const ikk2 = put(s2, "p1", IKKAKURISU, 3) // Lv2
    s2.players.p1.hand = [DAPHNE]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ikk2.instanceId })
    closeFlash(s2)
    handleAction(s2, "p2", { type: "takeLife" })
    assert(!s2.players.p1.field.spirits.some(x => x.cardId === IKKAKURISU), "招雷でイッカクリス破壊")
    assert(s2.players.p1.field.spirits.some(x => x.cardId === DAPHNE), "招雷でコスト6異合をノーコスト召喚")

    // 4c. e3 Lv3自ターン・メインステップ：相手効果で破壊されない
    const s3 = game("f48-18-own-main")
    const ikk3 = put(s3, "p1", IKKAKURISU, 4) // Lv3 (BP 7000)
    const oppSrc3 = put(s3, "p2", VANILLA_1, 1)
    assert(s3.phase === "main" && s3.turnPlayer === "p1", "自ターンメインステップ")
    engineResolveAction(s3, "p2", oppSrc3, { type: "destroy", count: 1 })
    assert(s3.players.p1.field.spirits.some(x => x.instanceId === ikk3.instanceId), "F48-18: 自ターンメインで相手効果破壊されない")

    // 4d. e3 Lv3自ターン・アタックステップ：バトル破壊もされない（alsoBattle）
    const s4 = game("f48-18-own-battle")
    const ikk4 = put(s4, "p1", IKKAKURISU, 4) // Lv3 BP 7000
    const blocker = put(s4, "p2", HYPERION, 3) // Lv2 BP 10000
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: ikk4.instanceId })
    closeFlash(s4)
    const bErr = handleAction(s4, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(bErr === null, `ブロック成立: ${bErr}`)
    closeFlash(s4)
    assert(s4.players.p1.field.spirits.some(x => x.instanceId === ikk4.instanceId), "F48-18: 自ターンバトル破壊されない")

    // 4e. e3 不成立：相手ターンは相手効果破壊を受ける
    const s5 = game("f48-18-opp-turn")
    const p1Src5 = put(s5, "p1", VANILLA_1, 1)
    const ikk5 = put(s5, "p2", IKKAKURISU, 4) // p1のターン中、p2のイッカクリス（相手ターン）
    engineResolveAction(s5, "p1", p1Src5, { type: "destroy", count: 1 })
    assert(!s5.players.p2.field.spirits.some(x => x.instanceId === ikk5.instanceId), "F48-18: 相手ターンは破壊される")

    // 4f. e3 不成立：Lv2では自ターンでも破壊される
    const s6 = game("f48-18-lv2")
    const ikk6 = put(s6, "p1", IKKAKURISU, 3) // Lv2
    const oppSrc6 = put(s6, "p2", VANILLA_1, 1)
    engineResolveAction(s6, "p2", oppSrc6, { type: "destroy", count: 1 })
    assert(!s6.players.p1.field.spirits.some(x => x.instanceId === ikk6.instanceId), "Lv2は破壊される")

    // 4g. e3 不成立：自分の効果では破壊される
    const s7 = game("f48-18-own-effect")
    const ikk7 = put(s7, "p1", IKKAKURISU, 4) // Lv3
    engineResolveAction(s7, "p1", ikk7, { type: "destroy", side: "own", count: 1 })
    assert(!s7.players.p1.field.spirits.some(x => x.instanceId === ikk7.instanceId), "自分の効果では破壊される")
}

console.log("=== 5. F49-16 / BS49-RV004: e1(オープン回収) / e3(召喚時) / e2(アクセル＋離脱効果抑止) ===")
{
    // 5a. e1: デッキからオープンされると手札に加わる
    const s = game("bs49-rv004-e1")
    s.players.p1.deck[0] = BUMBLE_B
    s.players.p1.hand = []
    resolveAction(s, "p1", { type: "reveal", count: 1, rest: "trash" })
    assert(s.players.p1.hand.includes(BUMBLE_B), "BS49-RV004-e1: オープン時手札に加わる")

    // 5b. e3: 召喚時ボイドからコア1個を自身に置く
    const s2 = game("bs49-rv004-e3")
    s2.players.p1.hand = [BUMBLE_B]
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    const summoned = s2.players.p1.field.spirits.find(x => x.cardId === BUMBLE_B)
    assert(summoned !== undefined && summoned.cores === 2, "BS49-RV004-e3: 召喚時コア+1（1→2）")

    // 5c. 対照：通常バウンスなら BS46-056（コスト2想獣）はライフコアで残る
    const sCtrl = game("f49-16-control-stay")
    const kepriCtrl = put(sCtrl, "p2", KEPRI, 1, true)
    resolveAction(sCtrl, "p1", { type: "return", to: "deckBottom", count: 1 })
    assert(sCtrl.players.p2.field.spirits.some(x => x.instanceId === kepriCtrl.instanceId), "対照：通常バウンスならケプリは残る")

    // 5d. e2: フラッシュアクセル → コスト2のBS46-056を疲労させ、残る効果を発揮させずデッキ下へ戻し、手元へ置く
    const s3 = game("f49-16-accel-suppress-stay")
    const atk = put(s3, "p1", VANILLA_1, 1)
    const kepri = put(s3, "p2", KEPRI, 1, false)
    s3.players.p1.hand = [BUMBLE_B]
    const p2LifeBefore = s3.players.p2.life
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const err = handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-RV004-e2" })
    assert(err === null, `アクセル使用成功: ${err}`)
    assert(!s3.players.p2.field.spirits.some(x => x.instanceId === kepri.instanceId), "F49-16: ケプリの残る効果を抑止してデッキ下へ")
    assert(s3.players.p2.deck[s3.players.p2.deck.length - 1] === KEPRI, "デッキの一番下に戻っている")
    assert(s3.players.p2.life === p2LifeBefore, "ケプリの残存コスト（ライフ）も支払われていない")
    assert(s3.players.p1.tegamoto.includes(BUMBLE_B), "使用後、手元に置かれる")

    // 5e. F49-16: onLeaveField 持ち（PX18-01）への suppressLeaveEffects 抑止と対照
    const sLeaveCtrl = game("f49-16-onleave-ctrl")
    put(sLeaveCtrl, "p2", HYPERION, 1)
    const p1LifeCtrl = sLeaveCtrl.players.p1.life
    resolveAction(sLeaveCtrl, "p1", { type: "return", to: "deckBottom", count: 1 })
    assert(sLeaveCtrl.players.p1.life === p1LifeCtrl - 1, "対照：通常バウンスならPX18-01のonLeaveFieldでライフ-1")

    const sLeaveSup = game("f49-16-onleave-sup")
    put(sLeaveSup, "p2", HYPERION, 1)
    const p1LifeSup = sLeaveSup.players.p1.life
    resolveAction(sLeaveSup, "p1", { type: "return", to: "deckBottom", count: 1, suppressLeaveEffects: true })
    assert(sLeaveSup.players.p1.life === p1LifeSup, "F49-16: suppressLeaveEffects時はPX18-01のonLeaveFieldを抑止")

    // 5f. F49-16: 他のカードの opponentSpiritReturned は止めない
    const sOther = game("f49-16-other-not-suppressed")
    const ganna = put(sOther, "p1", RIG_GANNA, 2) // Lv2
    const blocker = put(sOther, "p2", VANILLA_1, 1)
    const p2LifeOther = sOther.players.p2.life
    handleAction(sOther, "p1", { type: "nextPhase" })
    handleAction(sOther, "p1", { type: "attack", instanceId: ganna.instanceId })
    closeFlash(sOther)
    const bErrOther = handleAction(sOther, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(bErrOther === null, `5f ブロック成立: ${bErrOther}`)
    resolveAction(sOther, "p1", { type: "return", to: "hand", count: 1, suppressLeaveEffects: true })
    assert(sOther.players.p2.life === p2LifeOther - 1, "F49-16: 他カードのopponentSpiritReturnedは止めない")

    // 5g. e2 不成立（対象外のみの盤面）：コスト5のみ→疲労も戻しも起きない
    const sNoMatch1 = game("bs49-rv004-e2-cost5-only")
    const atk1 = put(sNoMatch1, "p1", VANILLA_1, 1)
    const c5 = put(sNoMatch1, "p2", COST5, 1, false)
    sNoMatch1.players.p1.hand = [BUMBLE_B]
    handleAction(sNoMatch1, "p1", { type: "nextPhase" })
    handleAction(sNoMatch1, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(sNoMatch1, "p2", { type: "pass" })
    handleAction(sNoMatch1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-RV004-e2" })
    assert(c5.isRested === false && sNoMatch1.players.p2.field.spirits.length === 1, "コスト5のみなら疲労もバウンスもなし")

    // 5h. e2 不成立：疲労状態のコスト3のみ→デッキ下に戻らない
    const sNoMatch2 = game("bs49-rv004-e2-cost3-rested-only")
    const atk2 = put(sNoMatch2, "p1", VANILLA_1, 1)
    const c3 = put(sNoMatch2, "p2", ASTERION, 1, true)
    sNoMatch2.players.p1.hand = [BUMBLE_B]
    handleAction(sNoMatch2, "p1", { type: "nextPhase" })
    handleAction(sNoMatch2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(sNoMatch2, "p2", { type: "pass" })
    handleAction(sNoMatch2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-RV004-e2" })
    assert(sNoMatch2.players.p2.field.spirits.some(x => x.instanceId === c3.instanceId), "コスト3はデッキ下に戻らない")

    // 5i. e2 不成立：回復状態のコスト2のみ（コスト4を疲労させた場合）→コスト2は回復のままなので戻らない
    const sNoMatch3 = game("bs49-rv004-e2-cost2-unrested", true)
    const atk3 = put(sNoMatch3, "p1", VANILLA_1, 1)
    const c2 = put(sNoMatch3, "p2", COST2, 1, false)
    const c4 = put(sNoMatch3, "p2", COST4, 1, false)
    sNoMatch3.players.p1.hand = [BUMBLE_B]
    handleAction(sNoMatch3, "p1", { type: "nextPhase" })
    handleAction(sNoMatch3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(sNoMatch3, "p2", { type: "pass" })
    handleAction(sNoMatch3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS49-RV004-e2" })
    assert(sNoMatch3.pendingChoice?.kind === "target", `疲労対象選択: ${sNoMatch3.pendingChoice?.kind}`)
    handleAction(sNoMatch3, "p1", { type: "resolveChoice", instanceId: c4.instanceId })
    assert(c4.isRested === true, "コスト4が疲労")
    assert(sNoMatch3.players.p2.field.spirits.some(x => x.instanceId === c2.instanceId), "回復状態のコスト2は戻らない")
}

console.log("=== 6. F49-18 / BS49-046: e1(煌臨) / e2a(召喚時) / e2b(煌臨時) / e3(ブロック中手札戻し) ===")
{
    // 6a. e2a: 召喚時 バースト破棄＋相手スピリット戻し
    const s = game("bs49-046-e2a")
    placeBurst(s, "p2", VANILLA_1)
    const opp = put(s, "p2", COST2, 1)
    s.players.p1.hand = [RIG_GANNA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.burst === null, "BS49-046-e2a: 相手バースト破棄")
    assert(!s.players.p2.field.spirits.some(x => x.instanceId === opp.instanceId), "BS49-046-e2a: 相手スピリット戻し")

    // 6b. e1 & e2b: アタックステップフラッシュで甲竜に煌臨＋バースト破棄＆相手スピリット戻し
    const s2 = game("bs49-046-e1-e2b")
    enableSoulCore(s2, { zone: "reserve" })
    const host = put(s2, "p1", SATRAE, 2) // 甲竜
    placeBurst(s2, "p2", VANILLA_1)
    const opp2 = put(s2, "p2", COST2, 1)
    s2.players.p1.hand = [RIG_GANNA]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const kErr = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kErr === null, `BS49-046-e1 煌臨成功: ${kErr}`)
    assert(host.cardId === RIG_GANNA, "甲竜に煌臨できた")
    assert(s2.players.p2.burst === null, "BS49-046-e2b: 煌臨時バースト破棄")
    assert(!s2.players.p2.field.spirits.some(x => x.instanceId === opp2.instanceId), "BS49-046-e2b: 煌臨時バウンス")

    // 6c. e1 不成立：甲竜でないスピリットには煌臨できない
    const s3 = game("bs49-046-e1-no-koryu")
    enableSoulCore(s3, { zone: "reserve" })
    const nonKoryu = put(s3, "p1", VANILLA_1, 2)
    s3.players.p1.hand = [RIG_GANNA]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: nonKoryu.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const kErr2 = handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonKoryu.instanceId })
    assert(kErr2 !== null, "甲竜以外には煌臨できない")

    // 6d. e3 成立（自分の効果）＋ターン1回制限
    const s4 = game("f49-18-own-effect-and-once")
    const ganna4 = put(s4, "p1", RIG_GANNA, 2) // Lv2
    const atk4b = put(s4, "p1", VANILLA_1, 1)
    const blk4a = put(s4, "p2", VANILLA_1, 1)
    const blk4b = put(s4, "p2", COST2, 1)
    const p2Life4 = s4.players.p2.life
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: ganna4.instanceId })
    closeFlash(s4)
    handleAction(s4, "p2", { type: "block", instanceId: blk4a.instanceId })
    resolveAction(s4, "p1", { type: "return", to: "hand", count: 1, filter: { cost: { max: 1 } } })
    assert(s4.players.p2.life === p2Life4 - 1, "F49-18: ブロック中相手スピリットの手札戻しでライフ-1")
    closeFlash(s4)
    // 同じターン2回目のアタック＆ブロック中手札戻し → ターン1回なので発動しない
    handleAction(s4, "p1", { type: "attack", instanceId: atk4b.instanceId })
    closeFlash(s4)
    handleAction(s4, "p2", { type: "block", instanceId: blk4b.instanceId })
    resolveAction(s4, "p1", { type: "return", to: "hand", count: 1 })
    assert(s4.players.p2.life === p2Life4 - 1, "F49-18: ターンに1回なので2回目は減らない")

    // 6e. e3 成立（相手自身の効果で戻る・Q7813: source.kind = "any"）
    const s5 = game("f49-18-opp-own-effect")
    const ganna5 = put(s5, "p1", RIG_GANNA, 2) // Lv2
    const blk5 = put(s5, "p2", VANILLA_1, 1)
    const p2Life5 = s5.players.p2.life
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: ganna5.instanceId })
    closeFlash(s5)
    handleAction(s5, "p2", { type: "block", instanceId: blk5.instanceId })
    resolveAction(s5, "p2", { type: "return", to: "hand", side: "own", count: 1 })
    assert(s5.players.p2.life === p2Life5 - 1, "F49-18(Q7813): 相手自身の効果で手札に戻ってもライフ-1")

    // 6f. e3 不成立：デッキ下に戻った場合（to: "hand" 欠け）
    const s6 = game("f49-18-to-deck")
    const ganna6 = put(s6, "p1", RIG_GANNA, 2) // Lv2
    const blk6 = put(s6, "p2", VANILLA_1, 1)
    const p2Life6 = s6.players.p2.life
    handleAction(s6, "p1", { type: "nextPhase" })
    handleAction(s6, "p1", { type: "attack", instanceId: ganna6.instanceId })
    closeFlash(s6)
    handleAction(s6, "p2", { type: "block", instanceId: blk6.instanceId })
    resolveAction(s6, "p1", { type: "return", to: "deckBottom", count: 1 })
    assert(s6.players.p2.life === p2Life6, "F49-18: デッキ下戻しでは発動しない")

    // 6g. e3 不成立：ブロックしていないスピリットが手札に戻った場合（whileBlocking 欠け）
    const s7 = game("f49-18-not-blocking")
    const ganna7 = put(s7, "p1", RIG_GANNA, 2) // Lv2
    const blk7 = put(s7, "p2", VANILLA_1, 1)
    const idle7 = put(s7, "p2", COST2, 1)
    const p2Life7 = s7.players.p2.life
    handleAction(s7, "p1", { type: "nextPhase" })
    handleAction(s7, "p1", { type: "attack", instanceId: ganna7.instanceId })
    closeFlash(s7)
    handleAction(s7, "p2", { type: "block", instanceId: blk7.instanceId })
    resolveAction(s7, "p1", { type: "return", to: "hand", count: 1, filter: { cost: { in: [2] } } })
    assert(!s7.players.p2.field.spirits.some(x => x.instanceId === idle7.instanceId), "非ブロック中が戻った")
    assert(s7.players.p2.life === p2Life7, "F49-18: 非ブロック中スピリットの手札戻しでは発動しない")

    // 6h. e3 不成立：Lv1では発動しない
    const s8 = game("f49-18-lv1")
    const ganna8 = put(s8, "p1", RIG_GANNA, 1) // Lv1
    const blk8 = put(s8, "p2", VANILLA_1, 1)
    const p2Life8 = s8.players.p2.life
    handleAction(s8, "p1", { type: "nextPhase" })
    handleAction(s8, "p1", { type: "attack", instanceId: ganna8.instanceId })
    closeFlash(s8)
    handleAction(s8, "p2", { type: "block", instanceId: blk8.instanceId })
    resolveAction(s8, "p1", { type: "return", to: "hand", count: 1 })
    assert(s8.players.p2.life === p2Life8, "Lv1では発動しない")

    // 6i. e3 不成立：相手ターンのアタックステップでは発動しない（turn: "own" 欠け）
    const s9 = game("f49-18-opp-turn")
    const atk9 = put(s9, "p1", VANILLA_1, 1)
    const ganna9 = put(s9, "p2", RIG_GANNA, 2) // p2側Lv2（相手ターン）
    const blk9 = put(s9, "p2", COST2, 1)
    const p1Life9 = s9.players.p1.life
    handleAction(s9, "p1", { type: "nextPhase" })
    handleAction(s9, "p1", { type: "attack", instanceId: atk9.instanceId })
    closeFlash(s9)
    handleAction(s9, "p2", { type: "block", instanceId: blk9.instanceId })
    resolveAction(s9, "p2", { type: "return", to: "hand", count: 1 })
    assert(ganna9.cores === 2 && s9.players.p1.life === p1Life9, "相手ターンでは発動しない")
}

console.log("すべてのチェックに合格しました 🎉（part2129）")
