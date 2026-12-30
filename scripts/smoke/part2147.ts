// smoke パート2147（BSC34 u07：F3435-4 asNexusDuringKeyword・F3435-5 burstSetImmunity.auraCondition・F3435-6 placeCores.ifBecameLevel、BSC34-012・BSC34-015・BSC35-XA04）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { isBurstSetImmune } from "../../shared/rules/level"
import { instanceSymbolUnits } from "../../shared/rules/symbols"
import { kourinCheck } from "../../shared/rules/kourin"
import { applyDeclaredBursts, fireBurstOnEvent } from "../../server/src/logic/keywords/burst"

const DELPHINUS = "BSC34-012" // ひとり神海賊デルファイナス（青・スピリット・コスト3・異合）
const RADIANT = "BSC34-015" // 獅子光皇レディアント・レオ（6色・スピリット・コスト5・天渡/光導/皇獣）
const YUME = "BSC35-XA04" // ［レインボーエトワールコーデ］虹野ゆめ（黄・スピリット・コスト7・星麗/詩姫/衣装）
const ABYSS = "BS41-X06" // 海賊龍皇ジークフリード・アビス（青・スピリット・コスト9・古竜/異合・煌臨コスト6以上・大煌海）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-097" // 燃えさかる戦場（赤・ネクサス）

// テスト補助用の既存カードを DB から引く
const NON_IGO_KOURIN6 = [...CARD_DB.values()].find(
    (c) =>
        c.type === "spirit" &&
        !c.family.includes("異合") &&
        c.effects.some(
            (e) =>
                e.kind === "kourin" &&
                e.from.includes("hand") &&
                e.onto === "spirit" &&
                e.filter.cost?.min === 6 &&
                e.filter.color === undefined &&
                e.filter.family === undefined,
        ),
)!
const SIMPLE_BRAVE = [...CARD_DB.values()].find((c) => c.type === "brave" && c.braveKind === "normal")!
const SIMPLE_ULTIMATE = [...CARD_DB.values()].find((c) => c.type === "ultimate" && c.levels.length >= 1)!
const COST5_SPIRIT = [...CARD_DB.values()].find((c) => c.type === "spirit" && c.cost === 5 && c.effects.length === 0) ?? [...CARD_DB.values()].find((c) => c.type === "spirit" && c.cost === 5)!
const HIGH_BP_SPIRIT = [...CARD_DB.values()].find((c) => c.type === "spirit" && (c.levels[0]?.bp ?? 0) >= 13000)!

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DELPHINUS).name === "ひとり神海賊デルファイナス" && getCard(DELPHINUS).cost === 3, "BSC34-012 はデルファイナス")
    assert(getCard(RADIANT).name === "獅子光皇レディアント・レオ" && getCard(RADIANT).cost === 5, "BSC34-015 はレディアント・レオ")
    assert(getCard(YUME).name === "［レインボーエトワールコーデ］虹野ゆめ" && getCard(YUME).cost === 7, "BSC35-XA04 は虹野ゆめ")
    assert(getCard(ABYSS).name === "海賊龍皇ジークフリード・アビス" && getCard(ABYSS).family.includes("異合"), "BS41-X06 は異合＋大煌海")
    assert(NON_IGO_KOURIN6 !== undefined, "非異合のコスト6以上煌臨カードがある")
    assert(SIMPLE_BRAVE !== undefined, "合体用ブレイヴがある")
    assert(SIMPLE_ULTIMATE !== undefined, "アルティメットがある")
    assert(HIGH_BP_SPIRIT !== undefined, "BP13000以上のスピリットがある")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F3435-4 / BSC34-012-e1: 【大煌海】で合体していない自身をネクサスとして煌臨元に追加（Q12332） ===")
{
    // 動く（非対話）：合体していないデルファイナス＋ネクサス1つが【大煌海】で追加され、コアはリザーブへ、相手スピリット2体破壊
    const s = game("f3435-4-ok")
    const abyss = putSpirit(s, "p1", ABYSS, 3)
    abyss.kourinOrigins = [VANILLA]
    const delph = putSpirit(s, "p1", DELPHINUS, 2)
    putNexus(s, "p1", NEXUS, 1)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    const reserveBefore = s.players.p1.reserve
    fireTrigger(s, "p1", abyss, "onKourin")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === delph.instanceId), "デルファイナスが場から煌臨元へ移った")
    assert(s.players.p1.field.nexuses.length === 0, "ネクサスも煌臨元へ移った")
    assert((abyss.kourinOrigins ?? []).includes(DELPHINUS), "デルファイナスがアビスの煌臨元カードに入った")
    assert((abyss.kourinOrigins ?? []).includes(NEXUS), "ネクサスもアビスの煌臨元カードに入った")
    assert(s.players.p1.reserve === reserveBefore + 3, "デルファイナスのコア2個＋ネクサスのコア1個がリザーブへ戻った")
    assert(s.players.p2.field.spirits.length === 0, "Q12332: 追加した2枚ぶんで相手スピリット2体が破壊された")
}
{
    // 動く（対話）：候補にデルファイナスが出て、選ぶと追加される／「追加しない」で断れる
    const s = game("f3435-4-interactive", true)
    const abyss = putSpirit(s, "p1", ABYSS, 3)
    abyss.kourinOrigins = [VANILLA]
    const delph = putSpirit(s, "p1", DELPHINUS, 2)
    putSpirit(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", abyss, "onKourin")
    assert(s.pendingChoice?.kind === "option", "任意の大煌海の発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(delph.instanceId), "対話の候補にデルファイナスが含まれる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: delph.instanceId })
    assert((abyss.kourinOrigins ?? []).includes(DELPHINUS), "対話で選んだデルファイナスが煌臨元に追加された")
    assert(s.players.p2.field.spirits.length === 0, "対話で追加した1枚ぶんで相手スピリット1体が破壊された")

    // 任意を断った場面
    const sDecline = game("f3435-4-decline", true)
    const abyss2 = putSpirit(sDecline, "p1", ABYSS, 3)
    abyss2.kourinOrigins = [VANILLA]
    const delph2 = putSpirit(sDecline, "p1", DELPHINUS, 1)
    putSpirit(sDecline, "p2", VANILLA, 1)
    fireTrigger(sDecline, "p1", abyss2, "onKourin")
    handleAction(sDecline, "p1", { type: "resolveChoice" })
    assert(sDecline.players.p1.field.spirits.some((x) => x.instanceId === delph2.instanceId), "断ればデルファイナスは場に残る")
    assert(sDecline.players.p2.field.spirits.length === 1, "断れば相手スピリットも破壊されない")
}
{
    // 動かない：合体している間は【大煌海】の候補に入らない
    const s = game("f3435-4-combined")
    const abyss = putSpirit(s, "p1", ABYSS, 3)
    abyss.kourinOrigins = [VANILLA]
    const delph = putSpirit(s, "p1", DELPHINUS, 2)
    const brave = createInstance(SIMPLE_BRAVE.cardId, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    delph.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    putSpirit(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", abyss, "onKourin")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === delph.instanceId), "合体中のデルファイナスは【大煌海】で煌臨元にならない")
    assert(!(abyss.kourinOrigins ?? []).includes(DELPHINUS), "合体中は煌臨元に追加されない")
    assert(s.players.p2.field.spirits.length === 1, "追加0枚なので相手スピリットは破壊されない")
}
{
    // 動かない：【大煌海】以外のネクサス参照（keyword無しの moveKourinOrigin）では候補にならない
    const s = game("f3435-4-outside")
    const abyss = putSpirit(s, "p1", ABYSS, 3)
    abyss.kourinOrigins = [VANILLA]
    const delph = putSpirit(s, "p1", DELPHINUS, 1)
    resolveAction(s, "p1", abyss, {
        type: "moveKourinOrigin",
        source: { from: "field", kinds: ["nexus"], filter: {}, count: { kind: "any" } },
        dest: { to: "kourinOrigin", host: "self" },
    })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === delph.instanceId), "【大煌海】以外ではネクサスとして扱われない")
}

console.log("=== 2. BSC34-012-e2 / e3: アタック時ドロー破棄・Lv2 異合《煌臨》時コスト6 ===")
{
    // e2: アタック時 1ドロー→手札1枚破棄
    const s = game("012-e2")
    const delph = putSpirit(s, "p1", DELPHINUS, 1)
    s.players.p1.hand = [VANILLA]
    const deckBefore = s.players.p1.deck.length
    fireTrigger(s, "p1", delph, "onAttack")
    assert(s.players.p1.deck.length === deckBefore - 1, "e2: 1枚ドローした")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "e2: その後手札1枚を破棄した")
}
{
    // e3: Lv2・自分のアタックステップ中、異合スピリットの《煌臨》ならコスト6として扱える
    const s = game("012-e3")
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.soulCore = { zone: "reserve" }
    const delph = putSpirit(s, "p1", DELPHINUS, 3) // Lv2
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [ABYSS, NON_IGO_KOURIN6.cardId]
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" }) // p1 にフラッシュ優先権
    const chkIgo = kourinCheck(s, "p1", 0, delph.instanceId, "hand")
    assert(typeof chkIgo !== "string", `e3動く: Lv2自分のアタックステップで異合煌臨（コスト6以上）の対象になる (${String(chkIgo)})`)
    const chkNonIgo = kourinCheck(s, "p1", 1, delph.instanceId, "hand")
    assert(typeof chkNonIgo === "string", "e3動かない: 非異合のコスト6以上煌臨の対象にはならない")

    // Lv1 では対象にならない
    delph.cores = 1
    refreshLevelAsOverrides(s)
    assert(typeof kourinCheck(s, "p1", 0, delph.instanceId, "hand") === "string", "e3動かない: Lv1ではコスト6にならず煌臨できない")
}

console.log("=== 3. F3435-5 / BSC34-015-e1: 相手の手札5枚以上の間セット時耐性 ===")
{
    const s = game("f3435-5-015")
    placeBurst(s, "p1", RADIANT)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 5枚
    assert(isBurstSetImmune(s, "p1", RADIANT, "p2") === true, "015-e1動く: 相手手札5枚以上で相手効果を受けない")
    assert(isBurstSetImmune(s, "p1", RADIANT, "p1") === false, "015-e1自他: 自分の効果は受ける")
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.burst === RADIANT, "015-e1動く: 相手手札5枚以上の間は相手のバースト破棄を受けない")

    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    assert(isBurstSetImmune(s, "p1", RADIANT, "p2") === false, "015-e1動かない: 相手手札4枚以下では相手効果を受ける")
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.burst === null, "015-e1動かない: 相手手札4枚以下なら相手のバースト破棄で破棄される")
}

console.log("=== 4. BSC34-015-e2: バースト（相手による自分のスピリット/アルティメット消滅/破壊後） ===")
{
    const s = game("015-e2-destroy")
    placeBurst(s, "p1", RADIANT)
    const oppUlt = putUltimate(s, "p2", SIMPLE_ULTIMATE.cardId, 1)
    const deckBefore = s.players.p1.deck.length
    fireBurstOnEvent(s, "p1", "ownSpiritDestroyed", { pid: "p1", cardId: SIMPLE_ULTIMATE.cardId }, undefined, undefined, { byOpponentEffect: true })
    applyDeclaredBursts(s)
    assert(s.players.p2.field.ultimates.every((u) => u.instanceId !== oppUlt.instanceId), "015-e2: 相手のアルティメットを手札に戻した")
    assert(s.players.p2.hand.includes(SIMPLE_ULTIMATE.cardId), "015-e2: 戻した相手アルティメットが手札にある")
    assert(s.players.p1.deck.length === deckBefore - 1, "015-e2: 1枚ドローした")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RADIANT), "015-e2: 効果発揮後、無償召喚された")
}
{
    // 消滅後にも発動し、自分の効果による破壊では発動しない
    const sVanish = game("015-e2-vanish")
    placeBurst(sVanish, "p1", RADIANT)
    fireBurstOnEvent(sVanish, "p1", "ownSpiritDestroyed", { pid: "p1", cardId: VANILLA }, undefined, undefined, { vanishedByOpponentEffect: true })
    applyDeclaredBursts(sVanish)
    assert(sVanish.players.p1.field.spirits.some((x) => x.cardId === RADIANT), "015-e2動く: 相手による消滅後にも発動し無償召喚される")

    const sSelf = game("015-e2-self")
    placeBurst(sSelf, "p1", RADIANT)
    fireBurstOnEvent(sSelf, "p1", "ownSpiritDestroyed", { pid: "p1", cardId: VANILLA }, undefined, undefined, { byOpponentEffect: false })
    applyDeclaredBursts(sSelf)
    assert(sSelf.players.p1.burst === RADIANT, "015-e2動かない: 自分の効果での破壊では発動しない")
}

console.log("=== 5. F3435-6 / BSC34-015-e3a・e3b: コア配置で新しくLv3になったら回復（Q12339） ===")
{
    // 動く（onAttack）：Lv2（4コア、Lv3必要5コア）の自身に1コア置いてLv3になる → 回復
    const s = game("f3435-6-attack-ok")
    const leo = putSpirit(s, "p1", RADIANT, 4)
    leo.isRested = true
    fireTrigger(s, "p1", leo, "onAttack")
    assert(leo.cores === 5, "015-e3a: ボイドからコア1個が置かれた")
    assert(!leo.isRested, "015-e3a動く: Lv2→Lv3になったので回復した")
}
{
    // 動かない（Q12339）：すでにLv3（5コア）のスピリットに置いても回復しない
    const s = game("f3435-6-already-lv3")
    const leo = putSpirit(s, "p1", RADIANT, 5)
    leo.isRested = true
    fireTrigger(s, "p1", leo, "onAttack")
    assert(leo.cores === 6, "015-e3a: コア自体は置かれる")
    assert(leo.isRested === true, "015-e3a動かない（Q12339）: すでにLv3なので回復しない")
}
{
    // 動かない：Lv2（3コア→4コア）のままLv3にならなければ回復しない
    const s = game("f3435-6-still-lv2")
    const leo = putSpirit(s, "p1", RADIANT, 3)
    leo.isRested = true
    fireTrigger(s, "p1", leo, "onAttack")
    assert(leo.cores === 4 && leo.isRested === true, "015-e3a動かない: Lv3にならなかったので回復しない")
}
{
    // 動く（onBlock + 対話あり）：相手アタッカーを eventTarget に受けつつ、味方のLv2個体を選んでLv3にする → 自身回復
    const s = game("f3435-6-block-interactive", true)
    const leo = putSpirit(s, "p1", RADIANT, 3) // Lv2（3コア）
    const allyLv2 = putSpirit(s, "p1", RADIANT, 4) // Lv2（4コア、+1でLv3）
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    leo.isRested = true
    fireTrigger(s, "p1", leo, "onBlock", "blocker", oppAtk.instanceId)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(allyLv2.instanceId), "015-e3b対話: コアを置く自分のスピリットを選べる")
    assert(s.pendingChoice?.kind === "target" && !s.pendingChoice.candidates.includes(oppAtk.instanceId), "015-e3b対話: 相手アタッカーは候補に混ざらない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: allyLv2.instanceId })
    assert(allyLv2.cores === 5 && !leo.isRested, "015-e3b動く: 味方がLv3になってレディアント・レオが回復した")
}
{
    // 動かない（Lv1）：Lv1では発揮しない
    const s = game("f3435-6-lv1")
    const leo = putSpirit(s, "p1", RADIANT, 1)
    leo.isRested = true
    fireTrigger(s, "p1", leo, "onAttack")
    assert(leo.cores === 1 && leo.isRested === true, "015-e3a動かない: Lv1では発揮しない")
}

console.log("=== 6. F3435-5 / BSC35-XA04-e1: 自分フィールドに七倉小春/桜庭ローラがいる間セット時耐性 ===")
{
    const koharu = { ...structuredClone(getCard(VANILLA)), cardId: "TEST-KOHARU", name: "［テスト］七倉小春" }
    const laura = { ...structuredClone(getCard(VANILLA)), cardId: "TEST-LAURA", name: "［テスト］桜庭ローラ" }
    const seirei3 = { ...structuredClone(getCard(VANILLA)), cardId: "TEST-SEIREI-3", name: "テスト星麗3", colors: ["yellow" as const], symbol: ["yellow" as const], cost: 3, family: ["星麗"] }
    const seirei4 = { ...structuredClone(getCard(VANILLA)), cardId: "TEST-SEIREI-4", name: "テスト星麗4", colors: ["yellow" as const], symbol: ["yellow" as const], cost: 4, family: ["星麗"] }
    const nonSeirei3 = { ...structuredClone(getCard(VANILLA)), cardId: "TEST-NONSEIREI-3", name: "テスト非星麗3", colors: ["yellow" as const], symbol: ["yellow" as const], cost: 3, family: ["想獣"] }
    for (const c of [koharu, laura, seirei3, seirei4, nonSeirei3]) CARD_DB.set(c.cardId, c)
    try {
        // e1: どちらもいない → 耐性なし
        const s0 = game("xa04-e1-none")
        placeBurst(s0, "p1", YUME)
        assert(isBurstSetImmune(s0, "p1", YUME, "p2") === false, "XA04-e1動かない: 対象名がいなければ相手効果を受ける")
        // 相手フィールドにだけいる → 耐性なし
        putSpirit(s0, "p2", koharu.cardId, 1)
        assert(isBurstSetImmune(s0, "p1", YUME, "p2") === false, "XA04-e1動かない: 相手フィールドにだけいても耐性なし")

        // e1: 七倉小春がいる → 耐性あり（相手のバースト破棄を受けない）
        const s1 = game("xa04-e1-koharu")
        placeBurst(s1, "p1", YUME)
        putSpirit(s1, "p1", koharu.cardId, 1)
        assert(isBurstSetImmune(s1, "p1", YUME, "p2") === true, "XA04-e1動く: 七倉小春がいれば相手効果を受けない")
        assert(isBurstSetImmune(s1, "p1", YUME, "p1") === false, "XA04-e1自他: 自分の効果は受ける")
        resolveAction(s1, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
        assert(s1.players.p1.burst === YUME, "XA04-e1動く: 七倉小春がいれば相手のバースト破棄を受けない")

        // e1: 桜庭ローラがいる → 耐性あり
        const s2 = game("xa04-e1-laura")
        placeBurst(s2, "p1", YUME)
        putSpirit(s2, "p1", laura.cardId, 1)
        assert(isBurstSetImmune(s2, "p1", YUME, "p2") === true, "XA04-e1動く: 桜庭ローラがいれば相手効果を受けない")

        // e2: バースト（相手スピリットのアタック後：コスト5以上ならBP12000以下3体破壊）
        const sB1 = game("xa04-e2-cost5")
        placeBurst(sB1, "p1", YUME)
        sB1.turnPlayer = "p2"
        sB1.phase = "attack"
        const atk5 = putSpirit(sB1, "p2", COST5_SPIRIT.cardId, 1)
        const low1 = putSpirit(sB1, "p2", VANILLA, 1)
        const low2 = putSpirit(sB1, "p2", VANILLA, 1)
        const highBp = putSpirit(sB1, "p2", HIGH_BP_SPIRIT.cardId, 1)
        handleAction(sB1, "p2", { type: "attack", instanceId: atk5.instanceId })
        assert(sB1.players.p1.field.spirits.some((x) => x.cardId === YUME), "XA04-e2: 無償召喚された")
        assert(
            !sB1.players.p2.field.spirits.some((x) => x.instanceId === low1.instanceId) &&
                !sB1.players.p2.field.spirits.some((x) => x.instanceId === low2.instanceId),
            "XA04-e2動く: コスト5以上のアタック後にBP12000以下の相手スピリットが破壊された",
        )
        assert(sB1.players.p2.field.spirits.some((x) => x.instanceId === highBp.instanceId), "XA04-e2: BP12000超は破壊されない")

        // e2 動かない: アタックしたスピリットがコスト4以下なら破壊しない
        const sB2 = game("xa04-e2-cost1")
        placeBurst(sB2, "p1", YUME)
        sB2.turnPlayer = "p2"
        sB2.phase = "attack"
        const atk1 = putSpirit(sB2, "p2", VANILLA, 1)
        const lowOther = putSpirit(sB2, "p2", VANILLA, 1)
        handleAction(sB2, "p2", { type: "attack", instanceId: atk1.instanceId })
        assert(sB2.players.p1.field.spirits.some((x) => x.cardId === YUME), "XA04-e2: コスト4以下でも無償召喚は行われる")
        assert(sB2.players.p2.field.spirits.some((x) => x.instanceId === lowOther.instanceId), "XA04-e2動かない: コスト4以下のアタックでは破壊しない")

        // e2 Q12445: 維持コア不足で召喚できなくても後半の破壊は発揮する
        const sB3 = game("xa04-e2-nosummon")
        sB3.players.p1.reserve = 0
        placeBurst(sB3, "p1", YUME)
        sB3.turnPlayer = "p2"
        sB3.phase = "attack"
        const atk5b = putSpirit(sB3, "p2", COST5_SPIRIT.cardId, 1)
        const lowTarget = putSpirit(sB3, "p2", VANILLA, 1)
        handleAction(sB3, "p2", { type: "attack", instanceId: atk5b.instanceId })
        assert(!sB3.players.p1.field.spirits.some((x) => x.cardId === YUME), "XA04-e2 Q12445: コア不足で召喚できなかった")
        assert(!sB3.players.p2.field.spirits.some((x) => x.instanceId === lowTarget.instanceId), "XA04-e2 Q12445: 召喚できなくても後半の破壊は発揮した")

        // e3: Lv3『自分のアタックステップ』系統：「星麗」を持つコスト3/5/7の自分のスピリットすべてに黄シンボル+1
        const s3 = game("xa04-e3")
        s3.turnPlayer = "p1"
        s3.phase = "attack"
        const yume = putSpirit(s3, "p1", YUME, 4) // Lv3（コスト7・星麗）
        const sCost3 = putSpirit(s3, "p1", seirei3.cardId, 1)
        const sCost4 = putSpirit(s3, "p1", seirei4.cardId, 1)
        const sNon = putSpirit(s3, "p1", nonSeirei3.cardId, 1)
        refreshLevelAsOverrides(s3)
        assert(instanceSymbolUnits(yume).length === 2, "XA04-e3動く: 自身（コスト7・星麗）に黄シンボル+1")
        assert(instanceSymbolUnits(sCost3).length === 2, "XA04-e3動く: コスト3・星麗に黄シンボル+1")
        assert(instanceSymbolUnits(sCost4).length === 1, "XA04-e3動かない: コスト4の星麗には付かない")
        assert(instanceSymbolUnits(sNon).length === 1, "XA04-e3動かない: 非星麗のコスト3には付かない")

        // Lv2 では付かない
        yume.cores = 2
        refreshLevelAsOverrides(s3)
        assert(instanceSymbolUnits(sCost3).length === 1, "XA04-e3動かない: Lv2では付かない")

        // メインステップでは付かない
        yume.cores = 4
        s3.phase = "main"
        refreshLevelAsOverrides(s3)
        assert(instanceSymbolUnits(sCost3).length === 1, "XA04-e3動かない: メインステップでは付かない")
    } finally {
        for (const c of [koharu, laura, seirei3, seirei4, nonSeirei3]) CARD_DB.delete(c.cardId)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2147）")
