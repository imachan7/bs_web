// smoke パート1896（BS41 u18：BS41-051・052・080・093 と bpSet / millCap.whenAtLeast / immune.whileAttacking）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    endTurn,
    fireSummonTrigger,
    getCard,
    giveBp,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB, clearBattle } from "../../server/src/logic/GameState"
import { millDeck } from "../../server/src/logic/zones/mill"
import { recordTimed } from "../../server/src/logic/EffectModules"
import { boardResistanceAgainst, cantBlockReason } from "../../shared/rules"

const C051 = "BS41-051" // 果物人レモネード（黄・コスト3・漂精）
const C052 = "BS41-052" // バランスのハネジーマウス（黄・コスト4・漂精）
const C080 = "BS41-080" // 華麗なるマウチュー城（黄・コスト3・ネクサス）
const C093 = "BS41-093" // ミラージュテンペスト（黄・コスト5・マジック）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const STRAWBERRY = "BS35-045" // 果物人ストロ・ベリィ（黄・コスト1・漂精）
const BRAVE_V = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・コスト3・合体条件：バニラ・合体時BP+2000）
const CASTLE_ULT = "BS24-X08" // アルティメット・キャッスルゴレム（青・コスト7・アルティメット）

// テスト用の仮カード（エアリフェルは別単位のため仮登録。オーラ持ちネクサスも検証用）
const TEST_AERIFEL = "TEST-BS41-U18-AERIFEL"
const TEST_AURA_1 = "TEST-BS41-U18-AURA1"
const TEST_AURA_2 = "TEST-BS41-U18-AURA2"

CARD_DB.set(TEST_AERIFEL, {
    ...getCard(VANILLA),
    cardId: TEST_AERIFEL,
    name: "風の熾天使エアリフェル",
    colors: ["yellow"],
    cost: 7,
    family: ["天霊"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
    effects: [],
})
CARD_DB.set(TEST_AURA_1, {
    ...getCard(C080),
    cardId: TEST_AURA_1,
    name: "テスト前オーラ",
    effects: [
        { id: `${TEST_AURA_1}-e1`, kind: "aura", levels: [1], aura: { type: "bp", target: "ownAll", amount: 3000 } },
    ],
})
CARD_DB.set(TEST_AURA_2, {
    ...getCard(C080),
    cardId: TEST_AURA_2,
    name: "テスト後オーラ",
    effects: [
        { id: `${TEST_AURA_2}-e1`, kind: "aura", levels: [1], aura: { type: "bp", target: "ownAll", amount: 4000 } },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C051).name === "果物人レモネード" && getCard(C051).type === "spirit", "051は果物人レモネード")
    assert(getCard(C052).name === "バランスのハネジーマウス" && getCard(C052).type === "spirit", "052はバランスのハネジーマウス")
    assert(getCard(C080).name === "華麗なるマウチュー城" && getCard(C080).type === "nexus", "080は華麗なるマウチュー城")
    assert(getCard(C093).name === "ミラージュテンペスト" && getCard(C093).type === "magic", "093はミラージュテンペスト")
    assert(getCard(STRAWBERRY).name === "果物人ストロ・ベリィ" && getCard(STRAWBERRY).cost === 1, "ストロ・ベリィはコスト1漂精")
    assert(getCard(CASTLE_ULT).name === "アルティメット・キャッスルゴレム" && getCard(CASTLE_ULT).type === "ultimate", "BS24-X08はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 051-1: 【増食：コスト1/5】召喚時でコスト1漂精を無償召喚し残りを破棄 ===")
{
    const s = game("051-zoushoku")
    s.players.p1.deck.unshift(STRAWBERRY, VANILLA)
    const lemonade = putSpirit(s, "p1", C051, 1)
    fireSummonTrigger(s, "p1", lemonade)
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === STRAWBERRY),
        "051-e1: 増食でコスト1の漂精が無償召喚される",
    )
    assert(s.players.p1.trashCards.includes(VANILLA), "051-e1: 残ったカードがトラッシュへ破棄される")
}

console.log("=== 051-2: BP+5000を受けた相手が1000になり、その後の+2000で3000、Lv変化・ターン終了 ===")
{
    const s = game("051-bpset-basic")
    const lemonade = putSpirit(s, "p1", C051, 3) // Lv2
    const opp = putSpirit(s, "p2", VANILLA, 1) // Lv1 BP1000, Lv2(2コア) BP3000, Lv3(3コア) BP4000
    giveBp(s, opp, 5000)
    // 全体ルール（timedRuleBp）の前の記録も足されないことを併せて確認
    recordTimed(s, {
        content: [{ type: "bp", amount: 1500 }],
        target: { kind: "rule", pid: "p2", filter: {} },
        until: "turn",
        ownerPid: "p2",
    })
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", opp) === 1000 + 5000 + 1500, "051-e2前: BP+5000 と全体ルール+1500 が乗っている")

    destroySpirit(s, "p1", lemonade.instanceId)
    assert(effectiveBp(s, "p2", opp) === 1000, `051-e2後: BPが1000になる（実際: ${effectiveBp(s, "p2", opp)}）`)

    // Lvが上がってもBPは変わらない
    opp.cores = 3
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", opp) === 1000, `051-e2: Lvが上がっても1000のまま（実際: ${effectiveBp(s, "p2", opp)}）`)

    // その後のBP+2000で3000になる
    giveBp(s, opp, 2000)
    assert(effectiveBp(s, "p2", opp) === 3000, `051-e2: 後のBP+2000で3000になる（実際: ${effectiveBp(s, "p2", opp)}）`)

    // その後の全体ルール+500も足される
    recordTimed(s, {
        content: [{ type: "bp", amount: 500 }],
        target: { kind: "rule", pid: "p2", filter: {} },
        until: "turn",
        ownerPid: "p2",
    })
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", opp) === 3500, `051-e2: 後の全体ルール+500で3500になる（実際: ${effectiveBp(s, "p2", opp)}）`)

    // ターンが終わると元に戻る（Lv3 BP4000）
    endTurn(s)
    assert(effectiveBp(s, "p2", opp) === 4000, `051-e2: ターン終了後は本来のBP4000に戻る（実際: ${effectiveBp(s, "p2", opp)}）`)
}

console.log("=== 051-2: 前からあるオーラ・ブレイヴは足されず、後から出たオーラ・ブレイヴは足される ===")
{
    const s = game("051-aura-brave")
    const lemonade = putSpirit(s, "p1", C051, 3) // Lv2
    const opp = putSpirit(s, "p2", VANILLA, 1) // Lv1 BP1000
    putNexus(s, "p2", TEST_AURA_1, 0) // 前からあるオーラ +3000
    attachBrave(s, "p2", opp, BRAVE_V) // 前から合体しているブレイヴ +2000
    assert(effectiveBp(s, "p2", opp) === 1000 + 3000 + 2000, "051-e2前: 前オーラ+3000と前ブレイヴ+2000が乗っている")

    destroySpirit(s, "p1", lemonade.instanceId)
    assert(effectiveBp(s, "p2", opp) === 1000, `051-e2後: 前オーラも前ブレイヴも足されず1000（実際: ${effectiveBp(s, "p2", opp)}）`)

    // 後から出たオーラ +4000 は足される
    putNexus(s, "p2", TEST_AURA_2, 0)
    assert(effectiveBp(s, "p2", opp) === 5000, `051-e2: 後から出たオーラ+4000で5000（実際: ${effectiveBp(s, "p2", opp)}）`)

    // 後から合体したブレイヴ +2000 は足される
    attachBrave(s, "p2", opp, BRAVE_V)
    assert(effectiveBp(s, "p2", opp) === 7000, `051-e2: 後から合体したブレイヴ+2000で7000（実際: ${effectiveBp(s, "p2", opp)}）`)
}

console.log("=== 051-2: アルティメットにも掛けられる／Lv1の破壊では働かない ===")
{
    const s = game("051-ult-and-lv1")
    const lemonadeLv2 = putSpirit(s, "p1", C051, 3) // Lv2
    const ult = putUltimate(s, "p2", CASTLE_ULT, 1) // Lv3 BP12000
    assert(effectiveBp(s, "p2", ult) === 12000, "アルティメットの元BPは12000")
    destroySpirit(s, "p1", lemonadeLv2.instanceId)
    assert(effectiveBp(s, "p2", ult) === 1000, `051-e2: アルティメットにも掛けられてBP1000になる（実際: ${effectiveBp(s, "p2", ult)}）`)

    // Lv1 の破壊では働かない
    const s2 = game("051-lv1-no-fire")
    const lemonadeLv1 = putSpirit(s2, "p1", C051, 1) // Lv1
    const opp = putSpirit(s2, "p2", VANILLA, 2) // Lv2 BP3000
    giveBp(s2, opp, 2000)
    destroySpirit(s2, "p1", lemonadeLv1.instanceId)
    assert(effectiveBp(s2, "p2", opp) === 5000, "051-e2: Lv1の破壊では働かずBP5000のまま")
}

console.log("=== 052-1: 自分1体・相手2体で1体戻す／同数では戻さない／アルティメットは数えない ===")
{
    // 自分1体（自身のみ）・相手2体 → 1体戻す
    const s = game("052-bounce")
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    const mouse = putSpirit(s, "p1", C052, 1)
    const oppHandBefore = s.players.p2.hand.length
    fireSummonTrigger(s, "p1", mouse)
    assert(s.players.p2.field.spirits.length === 1, "052-e1: 自分1体・相手2体で相手スピリット1体を手札に戻す")
    assert(s.players.p2.hand.length === oppHandBefore + 1, "052-e1: 相手の手札が1枚増える")

    // 同数（自分2体・相手2体）では戻さない
    const s2 = game("052-equal")
    putSpirit(s2, "p1", VANILLA, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    const mouse2 = putSpirit(s2, "p1", C052, 1)
    fireSummonTrigger(s2, "p1", mouse2)
    assert(s2.players.p2.field.spirits.length === 2, "052-e1: 同数（2体対2体）では戻さない")

    // 相手がスピリット1体＋アルティメット1体、自分が1体 → アルティメットは数えないので戻さない
    const s3 = game("052-ult-not-counted")
    putSpirit(s3, "p2", VANILLA, 1)
    putUltimate(s3, "p2", CASTLE_ULT, 1)
    const mouse3 = putSpirit(s3, "p1", C052, 1)
    fireSummonTrigger(s3, "p1", mouse3)
    assert(s3.players.p2.field.spirits.length === 1, "052-e1: アルティメットは体数に数えず、同数なので戻さない")
}

console.log("=== 080-1 & 080-2: 漂精BP+2000／12枚破棄→3枚、9枚そのまま、自分効果そのまま、BS24-X08貫通せず、Lv1不発 ===")
{
    const s = game("080-mill-cap")
    const castle = putNexus(s, "p1", C080, 1) // Lv2
    const hyosei = putSpirit(s, "p1", STRAWBERRY, 1) // 漂精 Lv1 BP1000
    const nonHyosei = putSpirit(s, "p1", VANILLA, 1) // 非漂精 Lv1 BP1000
    assert(effectiveBp(s, "p1", hyosei) === 3000, "080-e1: 漂精の自分のスピリットがBP+2000される")
    assert(effectiveBp(s, "p1", nonHyosei) === 1000, "080-e1: 非漂精の自分のスピリットはBP+されない")

    // 相手の12枚破棄 → 3枚になる
    const milled12 = millDeck(s, "p1", 12, "p2", { sourceType: "spirit" })
    assert(milled12 === 3, `080-e2: 相手の12枚破棄が3枚になる（実際: ${milled12}）`)

    // 相手の9枚破棄 → そのまま9枚
    const milled9 = millDeck(s, "p1", 9, "p2", { sourceType: "spirit" })
    assert(milled9 === 9, `080-e2: 相手の9枚破棄はそのまま9枚（実際: ${milled9}）`)

    // 自分の効果による12枚破棄 → そのまま12枚
    const milledOwn = millDeck(s, "p1", 12, "p1", { sourceType: "spirit" })
    assert(milledOwn === 12, `080-e2: 自分の効果による12枚破棄はそのまま12枚（実際: ${milledOwn}）`)

    // 相手の場にアルティメット・キャッスルゴレム（BS24-X08 Lv4、自分のアタックステップで「デッキは破棄されない」無効）がいても3枚になる（Q22808）
    s.turnPlayer = "p2"
    s.phase = "attack"
    putUltimate(s, "p2", CASTLE_ULT, 4) // Lv4
    refreshLevelAsOverrides(s)
    const milledWithCastle = millDeck(s, "p1", 12, "p2", { sourceType: "ultimate" })
    assert(milledWithCastle === 3, `080-e2: BS24-X08 Lv4がいても3枚になる（実際: ${milledWithCastle}）`)

    // Lv1 では働かない（12枚そのまま破棄される）
    castle.cores = 0
    refreshLevelAsOverrides(s)
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    const milledLv1 = millDeck(s, "p1", 12, "p2", { sourceType: "spirit" })
    assert(milledLv1 === 12, `080-e2: Lv1では働かず12枚そのまま破棄される（実際: ${milledLv1}）`)
}

console.log("=== 093-1: 指定した相手1体はアタック/ブロック不可／エアリフェルはアタック中だけ相手スピリット・マジックを受けない ===")
{
    const s = game("093-mirage")
    const aerifel = putSpirit(s, "p1", TEST_AERIFEL, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "main"
    s.players.p1.hand.push(C093)
    const castErr = handleAction(s, "p1", {
        type: "castMagic",
        handIndex: s.players.p1.hand.length - 1,
        timing: "flash",
    })
    assert(castErr === null, `093-e1: ミラージュテンペストを使用できる（実際: ${String(castErr)}）`)

    // 指定した相手1体はアタックもブロックもできない
    assert(timedHas(s, oppSp, "cantAttack"), "093-e1: 指定した相手スピリットがアタックできない")
    assert(timedHas(s, oppSp, "cantBlock") && cantBlockReason(s, "p2", oppSp, "p1", aerifel) !== null, "093-e1: 指定した相手スピリットがブロックできない")

    // アタック宣言の前は、相手のスピリット/マジックの効果を受ける
    assert(
        boardResistanceAgainst(s, "p1", aerifel, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null,
        "093-e1: アタック宣言前は相手スピリットの効果を受ける",
    )
    assert(
        boardResistanceAgainst(s, "p1", aerifel, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null,
        "093-e1: アタック宣言前は相手マジックの効果を受ける",
    )

    // アタックステップへ移ってアタック宣言後は、相手のスピリット・マジックの効果を受けない（ネクサスの効果は受ける）
    s.phase = "attack"
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: aerifel.instanceId })
    assert(atkErr === null, `093-e1: アタック宣言が成功する（実際: ${String(atkErr)}）`)
    assert(
        boardResistanceAgainst(s, "p1", aerifel, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null,
        "093-e1: アタック中は相手スピリットの効果を受けない",
    )
    assert(
        boardResistanceAgainst(s, "p1", aerifel, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" }) !== null,
        "093-e1: アタック中は相手マジックの効果を受けない",
    )
    assert(
        boardResistanceAgainst(s, "p1", aerifel, { actorPid: "p2", sourceType: "nexus", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null,
        "093-e1: アタック中でも相手ネクサスの効果は受ける",
    )

    // 実際に相手のマジック効果（破壊）を当てても破壊されない
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, aerifel.instanceId, ["red"], "magic")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.instanceId === aerifel.instanceId),
        "093-e1: アタック中は相手マジックの破壊を受けない",
    )

    // バトルが終わった後は再び相手のスピリット・マジックの効果を受ける
    clearBattle(s)
    assert(
        boardResistanceAgainst(s, "p1", aerifel, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null,
        "093-e1: バトル終了後は相手スピリットの効果を受ける",
    )
    assert(
        boardResistanceAgainst(s, "p1", aerifel, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null,
        "093-e1: バトル終了後は相手マジックの効果を受ける",
    )
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, aerifel.instanceId, ["red"], "magic")
    assert(
        !s.players.p1.field.spirits.some((sp) => sp.instanceId === aerifel.instanceId),
        "093-e1: バトル終了後は相手マジックで破壊される",
    )
}

summary()
