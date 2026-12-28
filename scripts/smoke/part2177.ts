// smoke パート2177（SD52-004・SD53-012・SD54-002・SD54-013：F5054-8 オープン追加回収・F5054-19 系統追加合体・F5054-20 青ネクサス回復）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canCombineBraveCount, braveCombineCandidates } from "../../shared/summon"
import { matchesBraveCondition } from "../../shared/rules/level"

const STRIKE_DA = "SD52-004" // ストライクガンダム［ディアクティブモード］（白・スピリット・コスト4）
const STRIKE = "SD52-005" // ストライクガンダム（白・スピリット・コスト4・MS）
const DUEL = "SD52-002" // デュエルガンダム（白・スピリット・コスト3・MS）
const GN_ARMS = "SD53-012" // GNアームズ TYPE-E（青・ブレイヴ・コスト3）
const EXIA = "SD53-X01" // ガンダムエクシア（青・スピリット）
const GEARA_ZULU = "SD54-002" // ギラ・ズール（赤・スピリット・コスト3）
const GARANCIERES = "SD54-013" // ガランシェール（赤・ネクサス・コスト2・母艦）
const UNICORN = "SD54-007" // ユニコーンガンダム［ユニコーンモード］（赤・スピリット・コスト5・MS）
const BANSHEE = "SD54-008" // ユニコーンガンダム2号機バンシィ［ユニコーンモード］（赤・スピリット・コスト5・MS）
const OPEN_SPIRIT = "BS01-067" // 自分のデッキ上5枚オープンするスピリット（緑）
const OPEN_MAGIC = "BS03-142" // 自分のデッキ上5枚オープンするマジック（青）
const BLUE_NEXUS = "BS03-117" // 士気高き大本営（青・ネクサス）
const RED_NEXUS = "BS01-100" // ルビーの太陽（赤・ネクサス）
const BRAVE_A = "BS10-063" // 飛槍獣バリ・スター（赤・ブレイヴ・コスト5。テストで一時的に系統「パイロット」を付与）
const BRAVE_B = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3・非パイロット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(STRIKE_DA).name === "ストライクガンダム［ディアクティブモード］" && getCard(STRIKE_DA).type === "spirit", "STRIKE_DA確認")
    assert(getCard(GN_ARMS).name === "GNアームズ TYPE-E" && getCard(GN_ARMS).type === "brave", "GN_ARMS確認")
    assert(getCard(GEARA_ZULU).name === "ギラ・ズール" && getCard(GEARA_ZULU).type === "spirit", "GEARA_ZULU確認")
    assert(getCard(GARANCIERES).name === "ガランシェール" && getCard(GARANCIERES).type === "nexus", "GARANCIERES確認")
    assert(getCard(BLUE_NEXUS).type === "nexus" && getCard(BLUE_NEXUS).colors.includes("blue"), "BLUE_NEXUS確認")
    assert(getCard(RED_NEXUS).type === "nexus" && getCard(RED_NEXUS).colors.includes("red"), "RED_NEXUS確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function withPilotBrave<T>(fn: () => T): T {
    const c = getCard(BRAVE_A)
    const orig = [...c.family]
    c.family = [...orig, "パイロット"]
    try {
        return fn()
    } finally {
        c.family = orig
    }
}

console.log("=== 1. SD52-004: Lv2召喚でストライクガンダムすべて＋白MS1枚／Lv1・メイン外・不一致では加えない ===")
{
    // 1a: Lv2・自分のメインステップに召喚
    const s = game("sd52-004-lv2")
    s.players.p1.hand = [STRIKE_DA]
    s.players.p1.deck = [STRIKE, DUEL, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(err === null, `1a: 召喚成功 (${err})`)
    assert(s.players.p1.hand.includes(STRIKE), "1a: ストライクガンダムを手札に加えた")
    assert(s.players.p1.hand.includes(DUEL), "1a: Lv2追加回収で白MS(デュエルガンダム)1枚を手札に加えた")
    assert(s.players.p1.hand.length === 2, `1a: 手札2枚 (${s.players.p1.hand.length})`)
    assert(s.players.p1.deck.length === 3, `1a: 残り2枚がデッキ上に戻った (${s.players.p1.deck.length})`)

    // 1b: Lv1で召喚すると追加の1枚は加わらない
    const s2 = game("sd52-004-lv1")
    s2.players.p1.hand = [STRIKE_DA]
    s2.players.p1.deck = [STRIKE, DUEL, VANILLA, VANILLA, VANILLA]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err2 === null, `1b: Lv1召喚成功 (${err2})`)
    assert(s2.players.p1.hand.includes(STRIKE), "1b: ストライクガンダムは加わる")
    assert(!s2.players.p1.hand.includes(DUEL), "1b: Lv1では追加の白MSは加わらない")

    // 1c: Lv2でも自分のメインステップ以外では追加の1枚は加わらない
    const s3 = game("sd52-004-attack")
    s3.phase = "attack"
    const inst3 = putSpirit(s3, "p1", STRIKE_DA, 2)
    s3.players.p1.deck = [STRIKE, DUEL, VANILLA, VANILLA, VANILLA]
    const eff1 = getCard(STRIKE_DA).effects.find((e) => e.id === "SD52-004-e1")!
    if (eff1.kind === "triggered") resolveAction(s3, "p1", inst3, eff1.action, "SD52-004-e1", getCard(STRIKE_DA).colors, "spirit")
    assert(s3.players.p1.hand.includes(STRIKE), "1c: アタックステップでも元効果は加わる")
    assert(!s3.players.p1.hand.includes(DUEL), "1c: メインステップ以外では追加回収しない")

    // 1d: 条件に合わないカード（赤MSのユニコーン）しか無いときは追加回収しない
    const s4 = game("sd52-004-nomatch")
    s4.players.p1.hand = [STRIKE_DA]
    s4.players.p1.deck = [UNICORN, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(s4.players.p1.hand.length === 0, `1d: 赤MSは白MS条件に合わないので加えない (${s4.players.p1.hand.length})`)
}

console.log("=== 2. SD54-002: Lv2召喚で元の枠＋ユニコーン1枚／他スピリットのオープンでは加えない ===")
{
    // 2a: Lv2召喚で赤母艦ネクサス(ガランシェール)＋ユニコーンを手札に
    const s = game("sd54-002-lv2")
    s.players.p1.hand = [GEARA_ZULU]
    s.players.p1.deck = [GARANCIERES, UNICORN, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(err === null, `2a: 召喚成功 (${err})`)
    assert(s.players.p1.hand.includes(GARANCIERES), "2a: 元効果で赤母艦ネクサス(ガランシェール)を手札に(Q24270)")
    assert(s.players.p1.hand.includes(UNICORN), "2a: Lv2追加回収でユニコーンガンダムを手札に(Q17207)")
    assert(s.players.p1.hand.length === 2, `2a: 手札2枚 (${s.players.p1.hand.length})`)

    // 2b: 他の自分のスピリットの効果で開いたときは SD54-002(opener:"self") は加えない
    const s2 = game("sd54-002-other-spirit")
    putSpirit(s2, "p1", GEARA_ZULU, 3) // Lv2で場にいる
    s2.players.p1.hand = [OPEN_SPIRIT]
    s2.players.p1.deck = [UNICORN, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s2.players.p1.hand.includes(UNICORN), "2b: 他スピリットのオープンではSD54-002はユニコーンを加えない")
}

console.log("=== 3. SD54-013: 他スピリットでパイロット回収／ネクサス・マジック・相手では不可／SD54-002と同時／Q24270／残り段なし ===")
withPilotBrave(() => {
    // 3a: 自分の他スピリットの効果で開いたときパイロットブレイヴ1枚を手札に
    const s = game("sd54-013-own-spirit")
    putNexus(s, "p1", GARANCIERES, 0) // Lv1
    s.players.p1.hand = [OPEN_SPIRIT]
    s.players.p1.deck = [BRAVE_A, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(BRAVE_A), "3a: 自分のスピリット効果のオープンでパイロットブレイヴを手札に加えた")

    // 3b: 非パイロットブレイヴしか無いときは加えない
    const sNo = game("sd54-013-no-pilot")
    putNexus(sNo, "p1", GARANCIERES, 0)
    sNo.players.p1.hand = [OPEN_SPIRIT]
    sNo.players.p1.deck = [BRAVE_B, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    handleAction(sNo, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!sNo.players.p1.hand.includes(BRAVE_B), "3b: 非パイロットブレイヴは加えない")

    // 3c: マジックの効果で開いたときは加えない
    const sMag = game("sd54-013-magic")
    putNexus(sMag, "p1", GARANCIERES, 0)
    sMag.players.p1.hand = [OPEN_MAGIC]
    sMag.players.p1.deck = [BRAVE_A, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const errMag = handleAction(sMag, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(errMag === null, `3c: マジック使用成功 (${errMag})`)
    assert(!sMag.players.p1.hand.includes(BRAVE_A), "3c: マジックの効果のオープンでは加えない")

    // 3d: ネクサスの効果で開いたときは加えない
    const sNex = game("sd54-013-nexus")
    const nex = putNexus(sNex, "p1", GARANCIERES, 0)
    sNex.players.p1.deck = [BRAVE_A, VANILLA, VANILLA, VANILLA]
    resolveAction(
        sNex,
        "p1",
        nex,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", count: 3 },
                { type: "moveCards", from: "revealed", count: "all", dest: "deckBottom" },
            ],
        },
        "test-nexus-open",
        ["red"],
        "nexus",
    )
    assert(!sNex.players.p1.hand.includes(BRAVE_A), "3d: ネクサスの効果のオープンでは加えない")

    // 3e: 相手の効果で開いたときは加えない（相手スピリットが自分のデッキを開く）
    const sOpp = game("sd54-013-opp")
    putNexus(sOpp, "p1", GARANCIERES, 0)
    const oppSp = putSpirit(sOpp, "p2", VANILLA, 1)
    sOpp.players.p1.deck = [BRAVE_A, VANILLA, VANILLA]
    resolveAction(
        sOpp,
        "p2",
        oppSp,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "opponentDeck", count: 2 },
                { type: "moveCards", from: "revealed", count: "all", dest: "deckBottom" },
            ],
        },
        "test-opp-open",
        ["red"],
        "spirit",
    )
    assert(!sOpp.players.p1.hand.includes(BRAVE_A), "3e: 相手の効果で自分のデッキが開かれても加えない")

    // 3f: SD54-002(Lv2) と SD54-013 が同時なら両方の枠が働く
    const sBoth = game("sd54-002-and-013")
    putNexus(sBoth, "p1", GARANCIERES, 0)
    sBoth.players.p1.hand = [GEARA_ZULU]
    sBoth.players.p1.deck = [GARANCIERES, UNICORN, BRAVE_A, VANILLA]
    handleAction(sBoth, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(sBoth.players.p1.hand.includes(GARANCIERES), "3f: 元効果でガランシェール")
    assert(sBoth.players.p1.hand.includes(UNICORN), "3f: SD54-002枠でユニコーン")
    assert(sBoth.players.p1.hand.includes(BRAVE_A), "3f: SD54-013枠でパイロットブレイヴ")
    assert(sBoth.players.p1.hand.length === 3, `3f: 合計3枚すべて手札に (${sBoth.players.p1.hand.length})`)

    // 3g: Q24270 トラッシュにあるガランシェールは効果で回収できない
    const sTrash = game("sd54-013-q24270-trash")
    const spT = putSpirit(sTrash, "p1", VANILLA, 1)
    sTrash.players.p1.trashCards = [GARANCIERES]
    resolveAction(
        sTrash,
        "p1",
        spT,
        { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: "nexus" } },
        "test-trash-recover",
        ["red"],
        "spirit",
    )
    assert(!sTrash.players.p1.hand.includes(GARANCIERES) && sTrash.players.p1.trashCards.includes(GARANCIERES), "3g(Q24270): トラッシュにあるガランシェールは回収できない")

    // 3h: 「残ったカードを動かす」段が無いオープン効果でも flushRevealedCardsIfIdle で漏れない
    const sNoRest = game("sd54-013-no-rest")
    putNexus(sNoRest, "p1", GARANCIERES, 0)
    const spN = putSpirit(sNoRest, "p1", VANILLA, 1)
    sNoRest.players.p1.deck = [BRAVE_A, VANILLA, VANILLA]
    resolveAction(sNoRest, "p1", spN, { type: "revealOpen", count: 2 }, "test-no-rest-open", ["red"], "spirit")
    // handleAction を通すと末尾で flushRevealedCardsIfIdle が呼ばれる
    handleAction(sNoRest, "p1", { type: "pass" })
    assert(sNoRest.players.p1.hand.includes(BRAVE_A), "3h: 残り移動の段が無くても追加回収が漏れない")
    assert(sNoRest.revealedCards === undefined, "3h: 公開ゾーンが片付いている")
})

console.log("=== 4. 対話あり(interactiveTargets:true)で選択の途中で止まって再開しても消えない・2回出ない ===")
{
    const s = game("sd54-002-interactive", true)
    s.players.p1.hand = [GEARA_ZULU]
    // 3枚オープン：ユニコーン2枚＋ガランシェール1枚（元効果は任意確認→ガランシェール回収→追加回収でユニコーン2枚から1枚選択→残り1枚）
    s.players.p1.deck = [GARANCIERES, UNICORN, BANSHEE, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 })
    assert(err === null, `4: 召喚開始 (${err})`)
    let steps = 0
    let extraPickCount = 0
    while (s.pendingChoice && steps < 10) {
        steps++
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const yes = pc.options?.find((o) => o.includes("発揮する") || o.includes("オープン") || o.includes("上")) ?? pc.options?.[0] ?? ""
            handleAction(s, pc.pid, { type: "resolveChoice", option: yes })
        } else if (pc.kind === "card") {
            if (pc.orderPick) {
                handleAction(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
            } else if (pc.prompt.includes("ギラ・ズール") && pc.cardZone === "reveal" && (pc.cardIndices?.length ?? 0) === 2) {
                extraPickCount++
                // 2枚目のユニコーン（バンシィ）を選ぶ
                handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![1]! })
            } else {
                handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
            }
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "4: 選択がすべて完了")
    assert(extraPickCount === 1, `4: 追加回収の選択がちょうど1回だけ出た (${extraPickCount})`)
    assert(s.players.p1.hand.includes(GARANCIERES), "4: 元効果のガランシェールが手札にある")
    assert(s.players.p1.hand.includes(BANSHEE) && !s.players.p1.hand.includes(UNICORN), "4: 選んだバンシィだけが手札にあり、選んでいないユニコーンはデッキへ戻った")
    assert(s.players.p1.hand.length === 2, `4: 手札は合計2枚（2回出ていない: ${s.players.p1.hand.length}）`)
    assert(s.players.p1.deck.length === 2, `4: 残り1枚がデッキに戻って合計2枚 (${s.players.p1.deck.length})`)
}

console.log("=== 5. SD53-012: パイロット追加合体／条件・順序・2枚目不可／トラッシュ回収1枚／青ネクサス回復 ===")
withPilotBrave(() => {
    // 5a: パイロットと合体中のコスト3以上ホストへ2つ目として合体できる
    const s = game("sd53-012-combine")
    const hostOk = putSpirit(s, "p1", DUEL, 1) // コスト3
    attachBrave(s, "p1", hostOk, BRAVE_A) // パイロット合体中
    assert(canCombineBraveCount(s, "p1", hostOk, GN_ARMS), "5a: パイロット合体中ホストへ数制限を通る")
    assert(matchesBraveCondition(s, "p1", hostOk, GN_ARMS), "5a: コスト3以上の合体条件も通る")
    assert(braveCombineCandidates(s, "p1", GN_ARMS).includes(hostOk.instanceId), "5a: 合体候補に含まれる")

    // 5b: パイロットがいないホスト（非パイロットブレイヴと合体中）へは追加合体できない
    const hostNoPilot = putSpirit(s, "p1", DUEL, 1)
    attachBrave(s, "p1", hostNoPilot, BRAVE_B)
    assert(!canCombineBraveCount(s, "p1", hostNoPilot, GN_ARMS), "5b: パイロット無しホストへは2つ目として合体できない")

    // 5c: コスト2以下のホストへはパイロットと合体中でも合体できない（合体条件コスト3以上は要る）
    const origBraveCost = getCard(BRAVE_A).cost
    getCard(BRAVE_A).cost = 1 // 合計コスト2（3未満）
    try {
        const hostLowCost = putSpirit(s, "p1", VANILLA, 1) // コスト1
        attachBrave(s, "p1", hostLowCost, BRAVE_A)
        assert(!matchesBraveCondition(s, "p1", hostLowCost, GN_ARMS), "5c: 合計コスト2以下のホストへは合体できない")
        assert(!braveCombineCandidates(s, "p1", GN_ARMS).includes(hostLowCost.instanceId), "5c: 合体候補に含まれない")
    } finally {
        getCard(BRAVE_A).cost = origBraveCost
    }

    // 5d: Q21683 順番を逆にして、GNアームズが先に付いているホストへ後からパイロットは合体できない
    const hostReverse = putSpirit(s, "p1", DUEL, 1)
    attachBrave(s, "p1", hostReverse, GN_ARMS)
    assert(!canCombineBraveCount(s, "p1", hostReverse, BRAVE_A), "5d(Q21683): GNアームズ合体中ホストへ後からパイロットは合体できない")

    // 5e: すでにパイロット＋GNアームズと合体中なら、2枚目のGNアームズは追加合体できない
    attachBrave(s, "p1", hostOk, GN_ARMS)
    assert(!canCombineBraveCount(s, "p1", hostOk, GN_ARMS), "5e: 2枚目のGNアームズは追加合体できない")

    // 5f: Q21680 トラッシュに2枚あっても「エクシア」召喚で手札に戻せるのは1枚だけ
    const sRet = game("sd53-012-q21680")
    sRet.players.p1.trashCards = [GN_ARMS, GN_ARMS]
    sRet.players.p1.hand = [EXIA]
    const errRet = handleAction(sRet, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(errRet === null, `5f: エクシア召喚成功 (${errRet})`)
    const retCount = sRet.players.p1.hand.filter((id) => id === GN_ARMS).length
    assert(retCount === 1 && sRet.players.p1.trashCards.filter((id) => id === GN_ARMS).length === 1, `5f(Q21680): 2枚あっても1枚だけ戻った (hand=${retCount})`)

    // 5g: 合体中アタック時：自分の青ネクサス1つを回復／赤ネクサスは回復しない／ターン1回
    const sRef = game("sd53-012-refresh")
    const atkHost = putSpirit(sRef, "p1", DUEL, 2)
    attachBrave(sRef, "p1", atkHost, GN_ARMS)
    const blueNex1 = putNexus(sRef, "p1", BLUE_NEXUS, 0, true)
    const blueNex2 = putNexus(sRef, "p1", BLUE_NEXUS, 0, true)
    const redNex = putNexus(sRef, "p1", RED_NEXUS, 0, true)
    sRef.phase = "attack"
    const errAtk = handleAction(sRef, "p1", { type: "attack", instanceId: atkHost.instanceId })
    assert(errAtk === null, `5g: アタック成功 (${errAtk})`)
    const refreshedBlues = [blueNex1, blueNex2].filter((n) => !n.isRested).length
    assert(refreshedBlues === 1, `5g: 青ネクサス1つだけ回復 (${refreshedBlues})`)
    assert(redNex.isRested, "5g: 赤ネクサスは回復しない")
    // 2回目のアタックではターン1回なので残りの青ネクサスは回復しない
    sRef.battle = null
    atkHost.isRested = false
    handleAction(sRef, "p1", { type: "attack", instanceId: atkHost.instanceId })
    const refreshedBlues2 = [blueNex1, blueNex2].filter((n) => !n.isRested).length
    assert(refreshedBlues2 === 1, `5g: 同ターン2回目のアタックでは回復しない (${refreshedBlues2})`)

    // 5h: 青ネクサスが無く赤ネクサスしか無いときは回復しない
    const sRefRed = game("sd53-012-refresh-red-only")
    const atkHost2 = putSpirit(sRefRed, "p1", DUEL, 2)
    attachBrave(sRefRed, "p1", atkHost2, GN_ARMS)
    const redOnly = putNexus(sRefRed, "p1", RED_NEXUS, 0, true)
    sRefRed.phase = "attack"
    handleAction(sRefRed, "p1", { type: "attack", instanceId: atkHost2.instanceId })
    assert(redOnly.isRested, "5h: 赤ネクサスしか無いときは回復しない")
})

console.log("=== 6. SD54-013-e3: 相手アタックステップのフラッシュでライフが減らない(アタック＆効果)／同名2つ目不可(Q24272) ===")
{
    const s = game("sd54-013-e3")
    const g1 = putNexus(s, "p1", GARANCIERES, 1) // Lv2
    const g2 = putNexus(s, "p1", GARANCIERES, 1) // 同名2つ目 Lv2
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const errAtk = handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(errAtk === null, `6: 相手アタック宣言 (${errAtk})`)
    // 防御側(p1)のフラッシュで1つ目のガランシェール Lv2 効果を使う
    const errAct1 = handleAction(s, "p1", { type: "activateAbility", instanceId: g1.instanceId, effectId: "SD54-013-e3" })
    assert(errAct1 === null, `6: ガランシェール1つ目のLv2効果発動 (${errAct1})`)
    assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === g1.instanceId), "6: コストで1つ目が破壊された")
    // Q24272: 優先権を p1 に戻しても、同じターンに2つ目のガランシェールのLv2効果は使えない
    handleAction(s, "p2", { type: "pass" })
    assert((s.priorityPlayer as PlayerId) === "p1", `6(Q24272): 優先権がp1に戻っている (${s.priorityPlayer})`)
    const errAct2 = handleAction(s, "p1", { type: "activateAbility", instanceId: g2.instanceId, effectId: "SD54-013-e3" })
    assert(errAct2 !== null && !errAct2.includes("優先権"), `6(Q24272): 同名2つ目は同ターンに使えない (${errAct2})`)
    // Q24271: 相手の効果でもライフが減らない
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", oppAtk, { type: "lifeCrush", count: 1, dest: "reserve" }, "test-opp-life-dmg", ["red"], "spirit")
    assert(s.players.p1.life === lifeBefore, `6(Q24271): 相手の効果でライフが減らない (${s.players.p1.life}/${lifeBefore})`)
    // フラッシュをパスしてライフ受け（ブロックしない）でもライフが減らない
    let guard = 0
    while (s.battle && guard < 10) {
        guard++
        if (s.isFlashTiming) {
            handleAction(s, s.priorityPlayer, { type: "pass" })
        } else {
            handleAction(s, "p1", { type: "takeLife" })
        }
    }
    assert(s.battle === null, "6(Q24271): バトルが完了した")
    assert(s.players.p1.life === lifeBefore, `6(Q24271): ブロックしないアタックでもライフが減らない (${s.players.p1.life}/${lifeBefore})`)
}

console.log("すべてのチェックに合格しました 🎉（part2177）")
