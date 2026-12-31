// smoke パート1864（煌臨編 段1：《煌臨》の土台と8枚。docs/design/KOURIN.md §4）
// [ソウルコア]の扱い25マス（§4.1 の表を写した期待値）、重ねる先5種×許可の有無（§4.2）、
// 条件を無視しても[ソウルコア]と重ねる先は緩まないこと、コスト5/6にできる（F4）、
// 探索者6枚の召喚時オープン、BS40-034、BS40-052（破壊時に置かずに重ねて残る）を確認する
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
import { canKourinOnto, kourinCheckCard } from "../../shared/rules/kourin"
import { judgeKourinSoul } from "../../shared/rules/kourinSoul"
import type { KourinSoulPlace, KourinSoulTreatment } from "../../shared/rules/kourinSoul"
import type { EffectDef, KourinMode } from "../../server/src/type"

const E004 = "BS40-004" // 赤の探索者エドウィック（赤・コスト3）
const E015 = "BS40-015" // 紫の探索者ディール（紫・コスト3）
const E026 = "BS40-026" // 緑の探索者プークスス（緑・コスト3）
const P034 = "BS40-034" // PO-KE8（白・コスト1）
const E036 = "BS40-036" // 白の探索者RZ-7（白・コスト3）
const E047 = "BS40-047" // 黄の探索者 天使メリエル（黄・コスト3）
const T052 = "BS40-052" // 煌めきの道化姫トリックスター（黄・コスト6）
const E057 = "BS40-057" // 青の探索者ケヴィン（青・コスト3）
const CP04 = "BS40-CP04" // 煌龍皇エグゼシードラゴン（赤・《煌臨：コスト5以上》・煌臨時ドロー1）
const ANGEL = "BS40-053" // 煌天使レジエル（黄・《煌臨：黄＆コスト3以上》）
const JAZZ = "BS40-019" // 魔界騎士ジャズワース（紫・《煌臨：紫＆コスト3以上》）
const HOST5 = "BS10-028" // マタンゴル（緑・コスト5・バニラ）
const RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED2 = "BS01-001" // ゴラドン（赤・コスト0・バニラ）
const BLUE_NEXUS = "BS40-077" // 青の聖遺物（青ネクサス・コスト4）
const PURPLE_NEXUS = "BS40-069" // 忘れられし英雄の肖像（紫ネクサス・コスト4）
const WHITE_MAGIC = "BS01-142" // ピュアエリクサー（白マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of [E004, E015, E026, E036, E047, E057]) {
        assert(getCard(id).type === "spirit" && getCard(id).cost === 3, `${id}はコスト3のスピリット`)
    }
    assert(getCard(P034).name === "PO-KE8" && getCard(P034).colors[0] === "white" && getCard(P034).cost === 1, "034")
    assert(getCard(T052).name === "煌めきの道化姫トリックスター" && getCard(T052).colors[0] === "yellow" && getCard(T052).cost === 6, "052")
    assert(getCard(CP04).colors[0] === "red" && getCard(ANGEL).colors[0] === "yellow", "CP04/053")
    assert(getCard(BLUE_NEXUS).type === "nexus" && getCard(BLUE_NEXUS).colors[0] === "blue", "青ネクサス")
    assert(getCard(PURPLE_NEXUS).type === "nexus" && getCard(PURPLE_NEXUS).colors[0] === "purple", "紫ネクサス")
    assert(getCard(HOST5).cost === 5 && getCard(RED).cost === 1, "HOST5/RED")
    // 印刷された《煌臨》は soul・onto を必ず持つ（§4.5）
    const kourin = getCard(CP04).effects.find((e) => e.kind === "kourin")
    assert(kourin?.kind === "kourin" && kourin.soul === "trash" && kourin.onto === "spirit", "CP04のsoul/onto")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const AS_PRINTED: KourinMode = { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" }

console.log("=== 1. [ソウルコア]の扱い25マス（KOURIN.md §4.1 の表を写す） ===")
{
    // 行＝扱い、列＝場所（フィールド・リザーブ・ライフ・トラッシュ・除外）
    const places: KourinSoulPlace[] = ["field", "reserve", "life", "trash", "removed"]
    const expected: Record<KourinSoulTreatment, boolean[]> = {
        // トラッシュに置くことで（ふつう）：トラッシュ・除外はできない
        trash: [true, true, true, false, false],
        // ゲームから除外することで：トラッシュからもできる。除外済みはできない
        exclude: [true, true, true, true, false],
        // トラッシュに置くかわりにライフに置く：ライフへはできない
        life: [true, true, false, false, false],
        // トラッシュに置かずに：トラッシュ・除外にあるとできない
        keep: [true, true, true, false, false],
        // トラッシュに置いたものとして：トラッシュ・除外にあってもできる
        treatAsPlaced: [true, true, true, true, true],
        // トラッシュに置くかわりにライフのコア1個をボイドに置く：トラッシュ・除外にあるとできない（Q13911）
        lifeToVoid: [true, true, true, false, false],
        // トラッシュに置くかわりに煌臨元の通常コア1個をトラッシュに置く：トラッシュ・除外にあるとできない（Q13665・Q13671）
        targetCoreToTrash: [true, true, true, false, false],
        // 《超煌臨》：リザーブ・トラッシュの[ソウルコア]を自分のスピリットに置く（Q1082・Q8169）
        toSpirit: [false, true, false, true, false],
    }
    const moveTo: Record<KourinSoulTreatment, string | null> = {
        trash: "trash",
        exclude: "removed",
        life: "life",
        keep: null,
        treatAsPlaced: null,
        lifeToVoid: null,
        targetCoreToTrash: null,
        toSpirit: "spirit",
    }
    for (const treatment of Object.keys(expected) as KourinSoulTreatment[]) {
        places.forEach((place, i) => {
            const judged = judgeKourinSoul(place, treatment)
            assert(judged.ok === expected[treatment][i], `${treatment} × ${place} は ${expected[treatment][i] ? "できる" : "できない"}`)
            assert(judged.moveTo === (judged.ok ? moveTo[treatment] : null), `${treatment} × ${place} の動かす先`)
        })
    }
    assert(judgeKourinSoul(null, "treatAsPlaced").ok === false, "[ソウルコア]が無ければ置いたものとしてもできない")
}

console.log("=== 2. 重ねる先（§4.2）：種類・許可・制限 ===")
{
    const s = game("onto")
    const host = put(s, "p1", HOST5, 3)
    const nexus = put(s, "p1", BLUE_NEXUS, 1)
    const cp04 = getCard(CP04).effects.find((e): e is Extract<EffectDef, { kind: "kourin" }> => e.kind === "kourin")!
    assert(canKourinOnto(s, "p1", CP04, cp04, AS_PRINTED, host), "スピリットには重ねられる")
    assert(!canKourinOnto(s, "p1", CP04, cp04, AS_PRINTED, nexus), "許可の無いネクサスには重ねられない")

    // アルティメットに重ねる印刷（onto:"ultimate"）はスピリットに重ねられない。
    // 条件を無視しても広がらない（Q6463）
    const ontoUltimate = { ...cp04, onto: "ultimate" as const, filter: { cost: { min: 99 } } }
    assert(!canKourinOnto(s, "p1", CP04, ontoUltimate, AS_PRINTED, host), "アルティメットに、と書かれたカードはスピリットに重ねられない")
    assert(
        !canKourinOnto(s, "p1", CP04, ontoUltimate, { ...AS_PRINTED, condition: "ignore" }, host),
        "条件を無視しても重ねる先は広がらない",
    )
    assert(
        canKourinOnto(s, "p1", CP04, cp04, { ...AS_PRINTED, condition: "ignore" }, put(s, "p1", RED, 1)),
        "条件を無視すればコストの合わないスピリットにも重ねられる",
    )

    // 許可の有無だけを見るため、条件の無い印刷として見る
    const free = { ...cp04, filter: {} }
    // ネクサス側の許可（仮の盤面：BS43-085 の形）
    const nexusCard = getCard(BLUE_NEXUS)
    nexusCard.effects.push({
        id: "test-nexus-grant",
        kind: "kourinOntoGrant",
        levels: null,
        grant: { onto: "self", filter: {}, phaseTurn: "any", minCores: 0, conditionIgnoreWhen: null },
    })
    try {
        assert(canKourinOnto(s, "p1", CP04, free, AS_PRINTED, nexus), "許可のあるネクサスには重ねられる")
        // スピリットとして扱っているネクサスには、許可があっても重ねられない（Q6597）
        nexus.asSpiritThisTurn = { bp: 1000, levelCores: [1] } as never
        assert(!canKourinOnto(s, "p1", CP04, free, AS_PRINTED, nexus), "スピリットとして扱っているネクサスには重ねられない")
        delete nexus.asSpiritThisTurn
    } finally {
        nexusCard.effects.pop()
    }

    // 重ねるカード側の許可（仮の盤面：BS41-066「コア1個以上の青の自分のネクサスにも」）
    const cp04Card = getCard(CP04)
    cp04Card.effects.push({
        id: "test-card-grant",
        kind: "kourinOntoGrant",
        levels: null,
        grant: { onto: "nexus", filter: { color: "blue", minCores: 1 } },
    })
    try {
        assert(canKourinOnto(s, "p1", CP04, free, AS_PRINTED, nexus), "カード側の許可で青のネクサスに重ねられる")
        const purpleNexus = put(s, "p1", PURPLE_NEXUS, 1)
        assert(!canKourinOnto(s, "p1", CP04, free, AS_PRINTED, purpleNexus), "青でないネクサスには重ねられない")
    } finally {
        cp04Card.effects.pop()
    }

    // スピリット状態のブレイヴ（仮の盤面：BS42-072〜077 の形）
    const braveCard = getCard(RED)
    const brave = put(s, "p1", RED, 3)
    // 種類だけブレイヴとして見るため、カードの種類を一時的に差し替える
    const originalType = braveCard.type
    braveCard.type = "brave"
    try {
        assert(!canKourinOnto(s, "p1", CP04, free, AS_PRINTED, brave), "許可の無いブレイヴには重ねられない")
        braveCard.effects.push({
            id: "test-brave-grant",
            kind: "kourinOntoGrant",
            levels: null,
            grant: { onto: "self", filter: { color: "yellow" }, phaseTurn: "any", minCores: 0, conditionIgnoreWhen: null },
        })
        try {
            assert(!canKourinOnto(s, "p1", CP04, free, AS_PRINTED, brave), "黄のカードしか重ねられない許可では赤は重ねられない（BS43-077）")
            assert(canKourinOnto(s, "p1", ANGEL, free, AS_PRINTED, brave), "黄のカードは重ねられる")
        } finally {
            braveCard.effects.pop()
        }
    } finally {
        braveCard.type = originalType
    }

    // 重ねるカードの制限（仮の盤面：CB02-058）。条件を無視しても無視できない（Q13001）
    const hostCard = getCard(HOST5)
    hostCard.effects.push({
        id: "test-restrict",
        kind: "kourinOntoGrant",
        levels: null,
        grant: { onto: "restrictCard", filter: { nameContains: "エテモン" } },
    })
    try {
        assert(!canKourinOnto(s, "p1", CP04, cp04, AS_PRINTED, host), "制限に合わないカードは重ねられない")
        assert(
            !canKourinOnto(s, "p1", CP04, cp04, { ...AS_PRINTED, condition: "ignore" }, host),
            "条件を無視しても制限は無視できない",
        )
    } finally {
        hostCard.effects.pop()
    }
}

console.log("=== 3. 軸は独立：条件を無視しても[ソウルコア]は要り、置かずにでも条件は要る ===")
{
    const s = game("axes")
    const host = put(s, "p1", RED, 1) // コスト1＝CP04の条件（コスト5以上）に合わない
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    const ignore: KourinMode = { from: "hand", soul: "asPrinted", condition: "ignore", timing: "byEffect" }
    assert(typeof kourinCheckCard(s, "p1", CP04, ignore, host.instanceId) === "string", "条件を無視しても、[ソウルコア]がトラッシュならできない")
    const keep: KourinMode = { from: "hand", soul: "keep", condition: "asPrinted", timing: "byEffect" }
    s.players.p1.soulCore = { zone: "reserve" }
    assert(typeof kourinCheckCard(s, "p1", CP04, keep, host.instanceId) === "string", "置かずに重ねるときも、条件が合わなければできない")
    const treated: KourinMode = { from: "hand", soul: "treatAsPlaced", condition: "ignore", timing: "byEffect" }
    s.players.p1.soulCore = { zone: "trash" }
    assert(typeof kourinCheckCard(s, "p1", CP04, treated, host.instanceId) !== "string", "置いたものとして＋条件無視なら、トラッシュにあってもできる")
}

console.log("=== 4. F4：コスト5/6にできる（探索者・PO-KE8） ===")
{
    // Lv2でコスト5として扱い、《煌臨：コスト5以上》を重ねる
    const s = game("f4-004")
    const explorer = put(s, "p1", E004, 3) // Lv2
    s.players.p1.hand = [CP04]
    assert(handleAction(s, "p1", { type: "attack", instanceId: explorer.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: explorer.instanceId }) === null, "コスト5として重ねる")
    assert(explorer.cardId === CP04, "重なった")
    assert(explorer.kourinOrigins?.[0] === E004, "探索者が煌臨元カードになった")
}
{
    // Lv1ではコスト5にできず重ねられない
    const s = game("f4-004b")
    const explorer = put(s, "p1", E004, 1) // Lv1
    s.players.p1.hand = [CP04]
    assert(handleAction(s, "p1", { type: "attack", instanceId: explorer.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: explorer.instanceId }) !== null, "Lv1では重ねられない")
    assert(explorer.cardId === E004, "重なっていない")
}
{
    // Lv3ではコスト6も選べる／Lv2では選べない（条件判定を直接見る）
    const s = game("f4-cost6")
    const explorer = put(s, "p1", E015, 6) // Lv3
    const cp04 = getCard(CP04).effects.find((e): e is Extract<EffectDef, { kind: "kourin" }> => e.kind === "kourin")!
    const cost6 = { ...cp04, filter: { cost: { min: 6 } } }
    assert(canKourinOnto(s, "p1", CP04, cost6, AS_PRINTED, explorer), "Lv3はコスト6として条件を満たす")
    explorer.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(!canKourinOnto(s, "p1", CP04, cost6, AS_PRINTED, explorer), "Lv2はコスト6にできない")
    assert(canKourinOnto(s, "p1", CP04, cp04, AS_PRINTED, explorer), "Lv2はコスト5として条件を満たす")
    explorer.timedEffectsDisabled = true
    assert(!canKourinOnto(s, "p1", CP04, cp04, AS_PRINTED, explorer), "効果すべてを失っている間は、コスト5にできない")
    delete explorer.timedEffectsDisabled
}
{
    // 相手のアタックステップだけ使える探索者（036）と、自分のアタックステップだけの探索者（047）
    const s = game("f4-036")
    const rz7 = put(s, "p1", E036, 3) // Lv2
    const attacker = put(s, "p2", RED, 1)
    s.players.p1.hand = [CP04]
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: rz7.instanceId }) === null, "相手のアタックステップにコスト5として重ねる")
    assert(rz7.cardId === CP04, "重なった")
}
{
    const s = game("f4-047")
    const meriel = put(s, "p1", E047, 3) // Lv2
    const attacker = put(s, "p2", RED, 1)
    s.players.p1.hand = [CP04]
    s.turnPlayer = "p2"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: meriel.instanceId }) !== null, "相手のアタックステップではコスト5にできない")
}
{
    // 034：Lv3で白のカードを重ねるときだけコスト5にできる
    const s = game("f4-034")
    const poke = put(s, "p1", P034, 4) // Lv3
    const cp04 = getCard(CP04).effects.find((e): e is Extract<EffectDef, { kind: "kourin" }> => e.kind === "kourin")!
    assert(!canKourinOnto(s, "p1", CP04, cp04, AS_PRINTED, poke), "赤のカードではコスト5にできない")
    const whiteKourin = { ...cp04 }
    // 白の《煌臨》持ちはまだ無いので、重ねるカードの色だけ白として見る
    const cp04Card = getCard(CP04)
    const originalColors = cp04Card.colors
    cp04Card.colors = ["white"]
    try {
        assert(canKourinOnto(s, "p1", CP04, whiteKourin, AS_PRINTED, poke), "白のカードならコスト5として重ねられる")
    } finally {
        cp04Card.colors = originalColors
    }
    poke.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    cp04Card.colors = ["white"]
    try {
        assert(!canKourinOnto(s, "p1", CP04, whiteKourin, AS_PRINTED, poke), "Lv2ではコスト5にできない")
    } finally {
        cp04Card.colors = originalColors
    }
}

{
    // 探索者6枚の e2（コスト5）・e3（コスト6）を全部発火させる
    for (const explorerId of [E004, E015, E026, E036, E047, E057]) {
        const s = game(`f4-all-${explorerId}`)
        const explorer = put(s, "p1", explorerId, 6) // Lv3
        s.turnPlayer = explorerId === E036 ? "p2" : "p1"
        const cp04 = getCard(CP04).effects.find((e): e is Extract<EffectDef, { kind: "kourin" }> => e.kind === "kourin")!
        assert(canKourinOnto(s, "p1", CP04, cp04, AS_PRINTED, explorer), `${explorerId} Lv3はコスト5として条件を満たす`)
        const cost6 = { ...cp04, filter: { cost: { min: 6 } } }
        assert(canKourinOnto(s, "p1", CP04, cost6, AS_PRINTED, explorer), `${explorerId} Lv3はコスト6として条件を満たす`)
    }
}

console.log("=== 5. 探索者：召喚時に3枚オープンし《煌臨》持ちすべてを手札へ ===")
for (const explorerId of [E004, E015, E026, E036, E047, E057]) {
    const s = game(`explorer-${explorerId}`)
    s.phase = "main"
    s.players.p1.deck = [CP04, RED, JAZZ, ...Array.from({ length: 37 }, () => RED)]
    s.players.p1.hand = [explorerId]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, `${explorerId}を召喚`)
    assert(s.players.p1.hand.includes(CP04) && s.players.p1.hand.includes(JAZZ), `${explorerId}：《煌臨》持ち2枚が手札に入った`)
    assert(s.players.p1.trashCards.includes(RED), `${explorerId}：残りは破棄された`)
}
{
    // 《煌臨》持ちが無ければ全部破棄
    const s = game("explorer-none")
    s.phase = "main"
    s.players.p1.deck = [RED, RED2, WHITE_MAGIC, ...Array.from({ length: 37 }, () => RED)]
    s.players.p1.hand = [E004]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "004を召喚")
    assert(s.players.p1.hand.length === 0, "手札は増えない")
    assert(s.players.p1.trashCards.length === 3, "オープンした3枚は全部破棄")
}

console.log("=== 6. 034：アタックできない／相手のスピリット・アルティメットの効果を受けない ===")
{
    const s = game("c034")
    const poke = put(s, "p1", P034, 2) // Lv2
    assert(handleAction(s, "p1", { type: "attack", instanceId: poke.instanceId }) !== null, "アタックできない")
    const source = put(s, "p2", HOST5, 3)
    resolveAction(s, "p2", source, { type: "destroy", count: 1, filter: { cost: { max: 1 } } } as never)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === poke.instanceId), "相手のスピリットの効果で破壊されない")
}

console.log("=== 7. 052：召喚時にトラッシュのマジックか《煌臨》持ちスピリットを手札へ ===")
{
    const s = game("c052-summon")
    s.phase = "main"
    s.players.p1.trashCards = [RED, WHITE_MAGIC]
    s.players.p1.hand = [T052]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "052を召喚")
    assert(s.players.p1.hand.includes(WHITE_MAGIC), "マジックカードが手札に戻った")
    assert(s.players.p1.trashCards.includes(RED), "《煌臨》を持たないスピリットは戻らない")
}
{
    const s = game("c052-summon2")
    s.phase = "main"
    s.players.p1.trashCards = [RED, ANGEL]
    s.players.p1.hand = [T052]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "052を召喚")
    assert(s.players.p1.hand.includes(ANGEL), "《煌臨》を持つスピリットカードが手札に戻った")
}

console.log("=== 8. 052：相手による破壊時、置かずに重ねて同じ状態で残る ===")
{
    // 相手メインステップの破壊でも、『お互いのアタックステップ』の《煌臨》ができる（Q6414）
    const s = game("c052-revive")
    s.phase = "main"
    s.turnPlayer = "p2"
    const trickster = put(s, "p1", T052, 3) // Lv2
    trickster.isRested = true
    const source = put(s, "p2", HOST5, 3)
    s.players.p1.hand = [ANGEL]
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", source, { type: "destroy", count: 1, filter: { color: "yellow" } } as never)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === trickster.instanceId), "フィールドに残った")
    assert(trickster.cardId === ANGEL, "手札のカードが重なった")
    assert(trickster.kourinOrigins?.[0] === T052, "052が煌臨元カードになった")
    assert(trickster.isRested === true, "同じ状態（疲労）のまま残る")
    assert(s.players.p1.soulCore?.zone === "reserve", "[ソウルコア]は置かれていない")
    assert(s.players.p1.hand.length === handBefore - 1, "重ねたカードは手札を離れた")
    assert((s.kourinsThisTurn?.p1?.length ?? 0) === 1, "「《煌臨》した」記録が積まれた")
}
{
    // 条件を満たさないカードでは残れない（Q6415）
    const s = game("c052-revive-ng")
    s.phase = "main"
    s.turnPlayer = "p2"
    const trickster = put(s, "p1", T052, 3)
    const source = put(s, "p2", HOST5, 3)
    s.players.p1.hand = [JAZZ] // 紫＆コスト3以上：052（黄）には重ねられない
    resolveAction(s, "p2", source, { type: "destroy", count: 1, filter: { color: "yellow" } } as never)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === trickster.instanceId), "条件を満たさないので破壊された")
    assert(s.players.p1.hand.includes(JAZZ), "重ねられなかったカードは手札に残る")
}
{
    // 手元のカードでは残れない（Q6416）
    const s = game("c052-revive-tegamoto")
    s.phase = "main"
    s.turnPlayer = "p2"
    const trickster = put(s, "p1", T052, 3)
    const source = put(s, "p2", HOST5, 3)
    s.players.p1.tegamoto = [ANGEL]
    resolveAction(s, "p2", source, { type: "destroy", count: 1, filter: { color: "yellow" } } as never)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === trickster.instanceId), "手元のカードでは残れない")
}
{
    // 自分の効果による破壊では働かない
    const s = game("c052-revive-own")
    s.phase = "main"
    const trickster = put(s, "p1", T052, 3)
    const source = put(s, "p1", HOST5, 3)
    s.players.p1.hand = [ANGEL]
    resolveAction(s, "p1", source, { type: "destroy", count: 1, side: "own", filter: { color: "yellow" } } as never)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === trickster.instanceId), "自分の効果による破壊では残らない")
}
{
    // 対話：重ねるカードが2枚あれば持ち主が選ぶ
    const s = game("c052-revive-interactive", true)
    s.phase = "main"
    s.turnPlayer = "p2"
    const trickster = put(s, "p1", T052, 3)
    const source = put(s, "p2", HOST5, 3)
    s.players.p1.hand = [ANGEL, CP04] // どちらも052（黄・コスト6）に重ねられる
    resolveAction(s, "p2", source, { type: "destroy", count: 1, filter: { color: "yellow" } } as never)
    // まず「残るか」の確認、次に重ねるカードの選択
    let guard = 0
    while (s.pendingChoice !== null && guard < 5) {
        guard += 1
        const choice = s.pendingChoice
        const options = choice.options ?? []
        if (options.length > 0) {
            const pick = options.find((o) => o.includes(getCard(CP04).name)) ?? options[0]!
            assert(handleAction(s, choice.pid, { type: "resolveChoice", option: pick }) === null, `選択に答える: ${pick}`)
        } else if (choice.cardIndices !== undefined && choice.cardIndices.length > 0) {
            const idx = choice.cardIndices.find((i) => s.players.p1.hand[i] === CP04) ?? choice.cardIndices[0]!
            assert(handleAction(s, choice.pid, { type: "resolveChoice", cardIndex: idx }) === null, "重ねるカードを選ぶ")
        } else {
            assert(handleAction(s, choice.pid, { type: "resolveChoice" }) === null, "確認に答える")
        }
    }
    assert(trickster.cardId === CP04, `選んだカードが重なった: ${trickster.cardId}`)
    assert(s.players.p1.hand.includes(ANGEL), "選ばなかったカードは手札に残る")
}

console.log("=== 9. 052 Lv2：相手の効果でコアを3個以下にされない ===")
{
    const s = game("c052-cores")
    const trickster = put(s, "p1", T052, 5) // Lv2
    const source = put(s, "p2", HOST5, 3)
    resolveAction(s, "p2", source, {
        type: "removeCores",
        count: 3,
        from: ["spirit"],
        to: "reserve",
        target: "one",
        filter: { color: "yellow" },
    } as never)
    assert(trickster.cores >= 4, `コアは4個以上残る: ${trickster.cores}`)
}

console.log("すべてのチェックに合格しました 🎉（part1864）")
