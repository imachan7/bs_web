// smoke パート2194（BS49 gw-u08：W49-5 / W49-13 / W49-14 と BS49-025 / 087 / 091 / 094）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardInstance } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { millDeck } from "../../server/src/logic/zones/mill"
import { nexusKindRules } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonModesFor } from "../../shared/rules/summonModes"
import { grandwalkerTakeableCores } from "../../shared/rules/grandwalker"

const AMENBO = "BS49-025" // アメンボーグX（緑・コスト2・怪虫）
const SHRINE = "BS49-087" // クリシュナの月冠神殿（白・コスト3・ネクサス・天渡）
const BUGS_REV = "BS49-091" // バグズリバース（緑・コスト4・マジック）
const GOKOKU = "BS49-094" // 護国ノ威光（青・コスト4・マジック）

const SUSANO = "BS49-X10" // 創界神スサノヲ（青/赤・創界神ネクサス）
const ORLICH = "BS49-029" // ゴッドシーカー 天騎士オールリィチ（緑・スピリット・殻人）
const HYDRA = "BS49-061" // ゴッドシーカー カミムスビハイドラ（青・スピリット・海首）
const CHIRYU = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）
const KAKUJIN = "BS01-070" // 月甲モノケイロス（緑・コスト5・殻人）
const MAGIC_OTHER = "BS01-125" // フレイムテンペスト等の代替に BS49-091 等も使えるが下で確認

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AMENBO).name === "アメンボーグX" && getCard(AMENBO).type === "spirit", "BS49-025")
    assert(getCard(SHRINE).name === "クリシュナの月冠神殿" && getCard(SHRINE).type === "nexus", "BS49-087")
    assert(getCard(BUGS_REV).name === "バグズリバース" && getCard(BUGS_REV).type === "magic", "BS49-091")
    assert(getCard(GOKOKU).name === "護国ノ威光" && getCard(GOKOKU).type === "magic", "BS49-094")
    assert(getCard(SUSANO).name === "創界神スサノヲ" && nexusKindRules(SUSANO).zone === "grandwalkers", "BS49-X10")
    assert(getCard(ORLICH).name === "ゴッドシーカー 天騎士オールリィチ", "BS49-029")
    assert(getCard(HYDRA).name === "ゴッドシーカー カミムスビハイドラ" && getCard(HYDRA).family.includes("海首"), "BS49-061")
    assert(getCard(CHIRYU).name === "ロクケラトプス" && getCard(CHIRYU).family.includes("地竜"), "BS01-002")
    assert(getCard(KAKUJIN).name === "月甲モノケイロス" && getCard(KAKUJIN).family.includes("殻人"), "BS01-070")
    assert(getCard(MAGIC_OTHER).type === "magic", "MAGIC_OTHER はマジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => KAKUJIN)
    s.players.p2.deck = Array.from({ length: 30 }, () => CHIRYU)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (nexusKindRules(cardId).zone === "grandwalkers") s.players[pid].field.grandwalkers.push(inst)
    else s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function withSyntheticCards<T>(cards: CardData[], fn: () => T): T {
    for (const c of cards) CARD_DB.set(c.cardId, c)
    try {
        return fn()
    } finally {
        for (const c of cards) CARD_DB.delete(c.cardId)
    }
}

function enterAttackFlash(s: GameState, attackerPid: PlayerId): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const atk = putSpirit(s, attackerPid, CHIRYU, 1)
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `アタック宣言が成立する: ${String(err)}`)
    assert(s.isFlashTiming, "アタック宣言後はフラッシュタイミング")
}

// =========================================================================
// 1. W49-5 / BS49-025 アメンボーグX
// =========================================================================
console.log("=== 1. BS49-025 アメンボーグX（W49-5） ===")
{
    // 1a. 自分のアタックステップのフラッシュ：創界神のコア1個をボイドに置いて召喚（維持コアはリザーブから1個）
    const s1 = game("bs49-025-gw-pay")
    const gw = putNexus(s1, "p1", SUSANO, 2)
    s1.players.p1.hand = [AMENBO]
    enterAttackFlash(s1, "p1")
    // 優先権は防御側 p2 → パスして p1 へ
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "025-1a: p2 フラッシュパス")
    s1.players.p1.reserve = 1 // 維持コア1個だけ（通常1コスト＋維持1＝2個には足りないが、創界神払いなら足りる）
    const modes1 = summonModesFor(s1, "p1", AMENBO, "hand")
    assert(modes1.some((m) => m.mode.kind === "flashSummon" && m.mode.grandwalkerPaySourceId === gw.instanceId), "025-1a: 創界神払いモードが出る")
    const opts1 = handUsageOptions(s1, "p1", 0)
    const gwOpt = opts1.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.mode.grandwalkerPaySourceId === gw.instanceId)
    const fixedOpt = opts1.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.mode.grandwalkerPaySourceId === undefined)
    assert(gwOpt !== undefined && gwOpt.usable === true, "025-1a: 創界神払い選択肢が usable")
    assert(fixedOpt !== undefined && fixedOpt.usable === false, "025-1a: リザーブ1個だけでは通常1コスト払いは usable でない")
    const err1 = handleAction(s1, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS49-025-e1", grandwalkerPaySourceId: gw.instanceId },
    })
    assert(err1 === null, `025-1a: 創界神のコア1個をボイドに置いて召喚できる (${String(err1)})`)
    assert(gw.cores === 1, `025-1a: 創界神のコアが 2 → 1 に減る (実=${gw.cores})`)
    assert(s1.players.p1.reserve === 0, `025-1a: 維持コア1個をリザーブから置く (実=${s1.players.p1.reserve})`)
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === AMENBO && sp.cores === 1), "025-1a: アメンボーグXがコア1個で召喚された")

    // 1b. 相手のアタックステップのフラッシュ：通常1コスト払いで召喚できる（創界神が無くても可）
    const s2 = game("bs49-025-fixed-pay")
    s2.players.p2.hand = [AMENBO]
    s2.players.p2.reserve = 2 // 1コスト＋維持コア1個
    enterAttackFlash(s2, "p1") // p1 アタック → 優先権は防御側 p2
    const modes2 = summonModesFor(s2, "p2", AMENBO, "hand")
    assert(modes2.length === 1 && modes2[0]!.mode.kind === "flashSummon" && modes2[0]!.mode.grandwalkerPaySourceId === undefined, "025-1b: 創界神無しなら通常1コスト払いのみ")
    const err2 = handleAction(s2, "p2", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS49-025-e1" },
    })
    assert(err2 === null, `025-1b: 相手アタックステップで1コスト支払って召喚できる (${String(err2)})`)
    assert(s2.players.p2.reserve === 0, `025-1b: 1コスト＋維持1＝2個消費 (実=${s2.players.p2.reserve})`)
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === AMENBO && sp.cores === 1), "025-1b: アメンボーグXが場に出た")

    // 1c. 否定1：創界神ネクサスにコアが0個なら創界神払いモードは出ない＆リザーブ1個では召喚できない
    const s3 = game("bs49-025-no-gw-cores")
    const emptyGw = putNexus(s3, "p2", SUSANO, 0)
    s3.players.p2.hand = [AMENBO]
    s3.players.p2.reserve = 1
    enterAttackFlash(s3, "p1")
    const modes3 = summonModesFor(s3, "p2", AMENBO, "hand")
    assert(!modes3.some((m) => m.mode.kind === "flashSummon" && m.mode.grandwalkerPaySourceId !== undefined), "025-1c: コア0の創界神は払い方に出ない")
    const err3Gw = handleAction(s3, "p2", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS49-025-e1", grandwalkerPaySourceId: emptyGw.instanceId },
    })
    assert(err3Gw !== null, "025-1c: コア0の創界神払い指定は拒否される")
    const err3Fixed = handleAction(s3, "p2", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS49-025-e1" },
    })
    assert(err3Fixed !== null, "025-1c: どちらも払えなければ召喚できない")

    // 1d. 否定2：創界神にコアがあっても、召喚するスピリットに置く維持コアが用意できなければ召喚できない
    const s4 = game("bs49-025-no-maintain")
    const gw4 = putNexus(s4, "p2", SUSANO, 3)
    s4.players.p2.hand = [AMENBO]
    s4.players.p2.reserve = 0
    enterAttackFlash(s4, "p1")
    const opt4 = handUsageOptions(s4, "p2", 0).find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.mode.grandwalkerPaySourceId === gw4.instanceId)
    assert(opt4 !== undefined && opt4.usable === false && opt4.usableField === false, "025-1d: 維持コア0では創界神払いも不可")
    const err4 = handleAction(s4, "p2", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS49-025-e1", grandwalkerPaySourceId: gw4.instanceId },
    })
    assert(err4 !== null, "025-1d: 維持コア不足で召喚が拒否される")

    // 1e. 否定3：メインステップのフラッシュ以外では flashSummon できない
    const s5 = game("bs49-025-main-no-flash")
    putNexus(s5, "p1", SUSANO, 2)
    s5.players.p1.hand = [AMENBO]
    assert(s5.phase === "main" && !s5.isFlashTiming, "025-1e: メインステップ非フラッシュ")
    const modes5 = summonModesFor(s5, "p1", AMENBO, "hand")
    assert(!modes5.some((m) => m.mode.kind === "flashSummon"), "025-1e: メインステップではフラッシュ召喚モードが出ない")
}

// =========================================================================
// 2. W49-13 / BS49-087 クリシュナの月冠神殿
// =========================================================================
console.log("=== 2. BS49-087 クリシュナの月冠神殿（W49-13） ===")
{
    const KRISHNA: CardData = {
        ...getCard(SUSANO),
        cardId: "TEST-KRISHNA-W",
        name: "創界神クリシュナ",
        colors: ["white"],
        family: ["創界神", "インディーダ"],
        effects: [],
    }
    const KRISHNA_MULTI: CardData = {
        ...getCard(SUSANO),
        cardId: "TEST-KRISHNA-MULTI",
        name: "創界神混色インディーダ",
        colors: ["white", "red"],
        family: ["創界神", "インディーダ"],
        effects: [],
    }
    const NON_INDIDA_W: CardData = {
        ...getCard(SUSANO),
        cardId: "TEST-WHITE-OTHER",
        name: "創界神白他系統",
        colors: ["white"],
        family: ["創界神", "オリン"],
        effects: [],
    }

    withSyntheticCards([KRISHNA, KRISHNA_MULTI, NON_INDIDA_W], () => {
        // 2a. e1: 系統：「天渡」を持つ（場でも手札でも）
        const s1 = game("bs49-087-e1")
        const shrine1 = putNexus(s1, "p1", SHRINE, 0)
        assert(spiritHasFamily(s1, "p1", shrine1, "天渡"), "087-e1: 場で系統「天渡」を持つ")
        assert(
            getCard(SHRINE).effects.some((e) => e.kind === "familyGrant" && e.family === "天渡" && e.alsoOutsideField === true),
            "087-e1: 場外でも天渡を持つ定義",
        )

        // 2b. e2: 自分の白1色インディーダ創界神は相手の効果で2個以下にならない（3個までは減る・Q22991）
        const s2 = game("bs49-087-e2-own")
        putNexus(s2, "p1", SHRINE, 0) // Lv1
        const ownK = putNexus(s2, "p1", "TEST-KRISHNA-W", 5)
        const oppK = putNexus(s2, "p2", "TEST-KRISHNA-W", 5)
        const multiK = putNexus(s2, "p1", "TEST-KRISHNA-MULTI", 5)
        const otherW = putNexus(s2, "p1", "TEST-WHITE-OTHER", 5)
        // p2（087の持ち主から見た相手）の効果でコアを5個取り除こうとする → 3個までしか減らない（2個だけ取れる）
        assert(grandwalkerTakeableCores(s2, "p1", ownK, "void", "p2") === 2, "087-e2: p1の白1色インディーダはp2の効果で3個までしか減らない")
        resolveAction(s2, "p2", null, { type: "takeGrandwalkerCores", pick: { side: "opponent", name: "創界神クリシュナ" }, count: 5, to: "void", share: "one" })
        assert(ownK.cores === 3, `087-e2: 5個から相手効果で3個まで減り、2個以下にならない (実=${ownK.cores})`)

        // 087 は持ち主指定無しなので、相手側（p2）の白1色インディーダ創界神も、p2（087の持ち主から見た相手）自身の効果で2個以下にならない
        assert(grandwalkerTakeableCores(s2, "p2", oppK, "void", "p2") === 2, "087-e2: p2の白1色インディーダもp2の効果で3個まで")
        // 逆に、087の持ち主（p1）の効果は止めない（自分・相手どちらの創界神からも5個全部取れる）
        assert(grandwalkerTakeableCores(s2, "p1", ownK, "void", "p1") === 3, "087-e2: 087の持ち主(p1)自身の効果は止めない")
        assert(grandwalkerTakeableCores(s2, "p2", oppK, "void", "p1") === 5, "087-e2: 087の持ち主(p1)の効果で相手の白1色インディーダから減らすのは止めない")

        // 2c. e2 否定：白を含む2色のインディーダ創界神／白1色だがインディーダでない創界神は対象外
        assert(grandwalkerTakeableCores(s2, "p1", multiK, "void", "p2") === 5, "087-e2(非該当): 白＋赤の2色インディーダは対象外")
        assert(grandwalkerTakeableCores(s2, "p1", otherW, "void", "p2") === 5, "087-e2(非該当): インディーダを持たない白1色創界神は対象外")

        // 2d. e3: Lv2『相手のターン』相手の効果によって相手の手札が増えたとき、1枚ドローできる（任意）
        const s3 = game("bs49-087-e3-opp-turn", true)
        putNexus(s3, "p1", SHRINE, 1) // Lv2
        s3.turnPlayer = "p2" // 相手のターン
        const beforeHand = s3.players.p1.hand.length
        resolveAction(s3, "p2", null, { type: "draw", side: "own", count: 1 })
        assert(s3.pendingChoice !== null && s3.pendingChoice.pid === "p1", "087-e3: 相手ターンに相手効果で相手手札が増えるとp1に任意ドロー確認が出る")
        assert(handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "087-e3: 発動を選ぶ")
        assert(s3.players.p1.hand.length === beforeHand + 1, `087-e3: p1が1枚ドローした (実=${s3.players.p1.hand.length})`)

        // 2e. e3 否定1：任意なので断ればドローしない
        const s3Decline = game("bs49-087-e3-decline", true)
        putNexus(s3Decline, "p1", SHRINE, 1)
        s3Decline.turnPlayer = "p2"
        resolveAction(s3Decline, "p2", null, { type: "draw", side: "own", count: 1 })
        assert(s3Decline.pendingChoice !== null, "087-e3(断る): 確認が出る")
        assert(handleAction(s3Decline, "p1", { type: "resolveChoice" }) === null, "087-e3: 発動しないを選ぶ")
        assert(s3Decline.players.p1.hand.length === 0, "087-e3: 断ればドローしない")

        // 2f. e3 否定2：自分のターンでは発揮しない／Lv1では発揮しない
        const s3OwnTurn = game("bs49-087-e3-own-turn", true)
        putNexus(s3OwnTurn, "p1", SHRINE, 1) // Lv2 だが自分のターン
        s3OwnTurn.turnPlayer = "p1"
        resolveAction(s3OwnTurn, "p2", null, { type: "draw", side: "own", count: 1 })
        assert(s3OwnTurn.pendingChoice === null && s3OwnTurn.players.p1.hand.length === 0, "087-e3(非該当): 自分のターンでは発揮しない")

        const s3Lv1 = game("bs49-087-e3-lv1", true)
        putNexus(s3Lv1, "p1", SHRINE, 0) // Lv1
        s3Lv1.turnPlayer = "p2"
        resolveAction(s3Lv1, "p2", null, { type: "draw", side: "own", count: 1 })
        assert(s3Lv1.pendingChoice === null && s3Lv1.players.p1.hand.length === 0, "087-e3(非該当): Lv1では発揮しない")
    })
}

// =========================================================================
// 3. W49-14 / BS49-091 バグズリバース & BS49-094 護国ノ威光
// =========================================================================
console.log("=== 3. BS49-091 バグズリバース & BS49-094 護国ノ威光（W49-14） ===")
{
    const ARES: CardData = {
        ...getCard(SUSANO),
        cardId: "TEST-ARES",
        name: "創界神アレス",
        colors: ["green"],
        family: ["創界神", "オリン"],
        effects: [],
    }
    const OPP_DRAW_BURST: CardData = {
        ...getCard(MAGIC_OTHER),
        cardId: "TEST-BURST-OPP-HAND",
        name: "相手手札増加バーストテスト",
        effects: [
            {
                id: "TEST-BOH-e1",
                kind: "burst",
                event: "opponentHandAdded",
                action: { type: "draw", side: "own", count: 1 },
            },
        ],
    }
    const OPP_HAND_WATCHER: CardData = {
        ...getCard(SHRINE),
        cardId: "TEST-OPP-HAND-WATCHER",
        name: "相手手札増加誘発テスト",
        effects: [
            {
                id: "TEST-OHW-e1",
                kind: "fieldEvent",
                levels: [1, 2],
                event: "opponentHandAdded",
                action: { type: "draw", side: "own", count: 1 },
            },
        ],
    }
    const OWN_DISCARD_WATCHER: CardData = {
        ...getCard(SHRINE),
        cardId: "TEST-OWN-DISCARD-WATCHER",
        name: "自分手札破棄誘発テスト",
        effects: [
            {
                id: "TEST-ODW-e1",
                kind: "fieldEvent",
                levels: [1, 2],
                event: "ownHandDiscardedByEffect",
                action: { type: "placeCores", from: "void", to: "reserve", count: 1 },
            },
        ],
    }

    withSyntheticCards([ARES, OPP_DRAW_BURST, OPP_HAND_WATCHER, OWN_DISCARD_WATCHER], () => {
        // --- BS49-091-e1: オールリィチのオープンで手札に加わり、自分の創界神にコア+1 ---
        {
            const s = game("bs49-091-e1")
            const gw = putNexus(s, "p1", SUSANO, 1)
            const orlich = putSpirit(s, "p1", ORLICH, 1)
            s.players.p1.deck = [BUGS_REV, CHIRYU, CHIRYU]
            resolveAction(s, "p1", orlich, { type: "revealOpen", count: 1 }, undefined, ["green"], "spirit", undefined, undefined, ORLICH)
            assert(s.players.p1.hand.includes(BUGS_REV), "091-e1: オールリィチのオープンで手札に加わる")
            assert(gw.cores === 2, `091-e1: 自分の創界神にコア+1 (実=${gw.cores})`)
        }
        // --- BS49-091-e2: 創界神アレスの効果でトラッシュに置かれたら手札に加わり、創界神にコア+1 ---
        {
            const s = game("bs49-091-e2")
            const ares = putNexus(s, "p1", "TEST-ARES", 1)
            s.players.p1.deck = [BUGS_REV, CHIRYU]
            millDeck(s, "p1", 1, "p1", { sourceType: "nexus", sourceCardId: "TEST-ARES", sourceInstanceId: ares.instanceId })
            assert(s.players.p1.hand.includes(BUGS_REV), "091-e2: 創界神アレスの破棄で手札に加わる")
            assert(ares.cores === 2, `091-e2: 自分の創界神にコア+1 (実=${ares.cores})`)
        }
        // --- BS49-091-e3 (動作・アレスコア支払い承諾): 全手札破棄→殻人ありで相手手札+手元(表+裏)枚数ドロー、相手効果・バースト抑止、自分誘発は残る ---
        {
            const s = game("bs49-091-e3-pay", true)
            const ares = putNexus(s, "p1", "TEST-ARES", 2)
            putNexus(s, "p1", "TEST-OWN-DISCARD-WATCHER", 1)
            putNexus(s, "p2", "TEST-OPP-HAND-WATCHER", 1)
            placeBurst(s, "p2", "TEST-BURST-OPP-HAND")
            s.players.p1.hand = [BUGS_REV, KAKUJIN, CHIRYU]
            // 相手の手札2枚＋表手元1枚＋裏手元1枚＝合計4枚
            s.players.p2.hand = [CHIRYU, CHIRYU]
            s.players.p2.tegamoto = [CHIRYU]
            s.players.p2.tegamotoFaceDown = [CHIRYU]
            const p1ReserveBefore = s.players.p1.reserve
            const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
            assert(err === null, `091-e3(払う): 使用が成立する (${String(err)})`)
            // 破棄とドロー4枚が先に解決し、その後にアレスのコア1個支払い確認が出る
            assert(s.players.p1.hand.length === 4, `091-e3: 相手手札2+表手元1+裏手元1=4枚ドロー (実=${s.players.p1.hand.length})`)
            assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "091-e3: 破棄・ドロー後にアレスコア支払い確認が出る")
            const payOpt = s.pendingChoice!.options?.find((o) => !o.includes("支払わない") && !o.includes("使わない") && !o.includes("置かない"))
            assert(payOpt !== undefined, `091-e3: 支払う選択肢がある (${JSON.stringify(s.pendingChoice!.options)})`)
            assert(handleAction(s, "p1", { type: "resolveChoice", option: payOpt! }) === null, "091-e3: アレスコア支払いを選ぶ")
            assert(ares.cores === 1, `091-e3: アレスのコアが 2 → 1 に減る (実=${ares.cores})`)
            assert(s.pendingChoice === null, "091-e3(払う): 相手のバースト確認も相手効果も出ない")
            assert(s.players.p2.hand.length === 2, `091-e3(払う): 相手の誘発ドロー・バーストドローが両方止まっている (実=${s.players.p2.hand.length})`)
            assert(s.players.p2.burst === "TEST-BURST-OPP-HAND", "091-e3(払う): 相手のバーストはセットされたまま")
            // 創界神アレスの緑軽減1でコスト4→3を払って -3、自分の破棄誘発でボイドからリザーブ +1 → before - 3 + 1
            assert(s.players.p1.reserve === p1ReserveBefore - 3 + 1, `091-e3(払う): 自分の誘発は止めない (実=${s.players.p1.reserve}, 期待=${p1ReserveBefore - 2})`)

            // 次の出来事には抑止が残らないことの確認
            resolveAction(s, "p1", null, { type: "draw", side: "own", count: 1 })
            assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "091-e3(次イベント): 次のドローでは相手バースト確認が通常どおり出る")
            assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "091-e3(次イベント): 相手バースト発動")
            assert(s.players.p2.hand.length === 4, `091-e3(次イベント): 次のドローでは相手バースト(+1)と誘発効果(+1)が両方通常どおり発揮する (実=${s.players.p2.hand.length})`)
        }
        // --- BS49-091-e3 (払わない): アレスコア支払いを断ると相手効果も相手バーストも通常どおり出る ---
        {
            const s = game("bs49-091-e3-decline", true)
            const ares = putNexus(s, "p1", "TEST-ARES", 2)
            putNexus(s, "p2", "TEST-OPP-HAND-WATCHER", 1)
            placeBurst(s, "p2", "TEST-BURST-OPP-HAND")
            s.players.p1.hand = [BUGS_REV, KAKUJIN]
            s.players.p2.hand = [CHIRYU]
            assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "091-e3(断る): 使用成立")
            assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.optional === true, "091-e3(断る): 任意の支払い確認")
            assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "091-e3(断る): 支払わないを選ぶ")
            assert(ares.cores === 2, "091-e3(断る): アレスのコアは減らない")
            // 相手バーストの確認が出る＆相手誘発効果も発揮する
            assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "091-e3(断る): 相手バースト確認が出る")
            assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "091-e3(断る): 相手バースト発動")
            assert(s.players.p2.hand.length === 3, `091-e3(断る): 相手初期1+バースト1+誘発1=3枚 (実=${s.players.p2.hand.length})`)
        }
        // --- BS49-091-e3 (否定：殻人を1枚も破棄しないときはドローしない) ---
        {
            const s = game("bs49-091-e3-no-kakujin")
            s.players.p1.hand = [BUGS_REV, CHIRYU]
            s.players.p2.hand = [CHIRYU, CHIRYU]
            assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "091-e3(殻人なし): 使用成立")
            assert(s.players.p1.hand.length === 0, `091-e3(殻人なし): 殻人を破棄していないのでドローしない (実=${s.players.p1.hand.length})`)
        }

        // --- BS49-094-e1: カミムスビハイドラのオープンで手札に加わり、自分の創界神にコア+1 ---
        {
            const s = game("bs49-094-e1")
            const gw = putNexus(s, "p1", SUSANO, 1)
            const hydra = putSpirit(s, "p1", HYDRA, 1)
            s.players.p1.deck = [GOKOKU, CHIRYU, CHIRYU]
            resolveAction(s, "p1", hydra, { type: "revealOpen", count: 1 }, undefined, ["blue"], "spirit", undefined, undefined, HYDRA)
            assert(s.players.p1.hand.includes(GOKOKU), "094-e1: カミムスビハイドラのオープンで手札に加わる")
            assert(gw.cores === 2, `094-e1: 自分の創界神にコア+1 (実=${gw.cores})`)
        }
        // --- BS49-094-e2: 創界神スサノヲの効果でトラッシュに置かれたら手札に加わり、創界神にコア+1 ---
        {
            const s = game("bs49-094-e2")
            const susano = putNexus(s, "p1", SUSANO, 1)
            s.players.p1.deck = [GOKOKU, CHIRYU]
            millDeck(s, "p1", 1, "p1", { sourceType: "nexus", sourceCardId: SUSANO, sourceInstanceId: susano.instanceId })
            assert(s.players.p1.hand.includes(GOKOKU), "094-e2: 創界神スサノヲの破棄で手札に加わる")
            assert(susano.cores === 2, `094-e2: 自分の創界神にコア+1 (実=${susano.cores})`)
        }
        // --- BS49-094-e3 (両方選べる＋Q25654確認＋スサノヲ支払い承諾で相手効果・バースト抑止) ---
        {
            const s = game("bs49-094-e3-both", true)
            const susano = putNexus(s, "p1", SUSANO, 2)
            putNexus(s, "p2", "TEST-OPP-HAND-WATCHER", 1)
            placeBurst(s, "p2", "TEST-BURST-OPP-HAND")
            s.players.p1.hand = [GOKOKU, KAKUJIN]
            // ドロー3枚は 地竜1枚(CHIRYU)＋それ以外2枚(KAKUJIN, MAGIC_OTHER) → 合計：地竜1枚＋それ以外3枚
            s.players.p1.deck = [CHIRYU, KAKUJIN, MAGIC_OTHER, KAKUJIN]
            s.players.p2.hand = [CHIRYU]
            assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "094-e3(両モード): 使用成立")
            // モード選択が出る（2択とも選べる）
            assert(s.pendingChoice !== null && s.pendingChoice.options?.length === 2, `094-e3: 2モードとも選べる (${JSON.stringify(s.pendingChoice?.options)})`)
            // 「それ以外のカード3枚」を選ぶ → 候補に地竜(CHIRYU)が入らないこと（Q25654）
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "094-e3: それ以外3枚モードを選択")
            let picked = 0
            while (s.pendingChoice !== null && s.pendingChoice.kind === "card") {
                const chiryuIdx = s.players.p1.hand.indexOf(CHIRYU)
                assert(
                    s.pendingChoice.cardIndices !== undefined && !s.pendingChoice.cardIndices.includes(chiryuIdx),
                    `094-e3(Q25654): 「それ以外」の候補に地竜(idx=${chiryuIdx})が入らない (${JSON.stringify(s.pendingChoice.cardIndices)})`,
                )
                assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! }) === null, `094-e3: ${picked + 1}枚目を破棄`)
                picked++
            }
            assert(picked >= 1, `094-e3(Q25654): 手札破棄選択を通った (回数=${picked})`)
            assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === CHIRYU, `094-e3(Q25654): それ以外3枚破棄後に地竜だけ残る (手札=${JSON.stringify(s.players.p1.hand)})`)
            assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "option", "094-e3: 破棄後にスサノヲコア支払い確認が出る")
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "094-e3: スサノヲコア支払い")
            assert(susano.cores === 1, `094-e3: スサノヲのコアが 2 → 1 (実=${susano.cores})`)
            assert(s.pendingChoice === null, "094-e3(払う): 相手バースト確認が出ない")
            assert(s.players.p2.hand.length === 1, `094-e3(払う): 相手効果もバーストも不発 (実=${s.players.p2.hand.length})`)
            assert(s.players.p2.burst === "TEST-BURST-OPP-HAND", "094-e3(払う): 相手バーストは伏せたまま")
        }
        // --- BS49-094-e3 (片方しかできない：地竜/海首スピリットしか無いとき「それ以外3枚」は出ず地竜1枚破棄のみ) ---
        {
            const s = game("bs49-094-e3-only-chiryu", true)
            s.players.p1.hand = [GOKOKU]
            s.players.p1.deck = [CHIRYU, HYDRA, CHIRYU, KAKUJIN] // 3枚ドローしても地竜2+海首1で「それ以外」は0枚
            assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "094-e3(地竜/海首のみ): 使用成立")
            // 実行可能なモードが1つだけなのでモード選択を飛ばし、直接1枚破棄の選択（または解決）へ進む
            assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", `094-e3(片方のみ): モード選択を出さず直接1枚破棄のカード選択へ (kind=${String(s.pendingChoice?.kind)})`)
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "094-e3(片方のみ): 1枚破棄")
            assert(s.players.p1.hand.length === 2, `094-e3(片方のみ): 3枚ドロー−1枚破棄=2枚残る (実=${s.players.p1.hand.length})`)
        }
        // --- BS49-094-e3 (片方しかできない：地竜/海首スピリットが1枚も無いとき「地竜/海首1枚」は出ず「それ以外3枚」のみ) ---
        {
            const s = game("bs49-094-e3-only-other", true)
            s.players.p1.hand = [GOKOKU]
            s.players.p1.deck = [KAKUJIN, MAGIC_OTHER, AMENBO, KAKUJIN] // 3枚とも地竜/海首スピリットではない
            assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "094-e3(それ以外のみ): 使用成立")
            // モード1択なのでモード選択を飛ばし、直接「それ以外3枚」の破棄選択へ進む
            let picked2 = 0
            while (s.pendingChoice !== null && s.pendingChoice.kind === "card") {
                assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! }) === null, `094-e3(それ以外のみ): ${picked2 + 1}枚目破棄`)
                picked2++
            }
            assert(s.pendingChoice === null, "094-e3(それ以外のみ): 3枚破棄で完了（スサノヲ無しなので支払い確認も無し）")
            assert(s.players.p1.hand.length === 0, `094-e3(それ以外のみ): 3枚すべて破棄 (実=${s.players.p1.hand.length})`)
        }
    })
}

console.log("すべてのチェックに合格しました 🎉（part2194）")
