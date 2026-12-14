// smoke パート1426（BS33 u14：F30 setBurstFromHand handAndTegamoto・F31 aura opponentAll・F32 起導 targetAll・availableFromSource ソウルコア除外）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { applyKidoTargetAll } from "../../server/src/logic/keywords/kidoTargetAll"

const KYO = "BS33-048" // 戦国姫 京（黄・スピリット・コスト5）
const BAKERU = "BS33-049" // 戦国六武将バケルカッツェ（黄・アルティメット・コスト6）
const GARDEN = "BS33-069" // 姫たちの空中庭園（黄・ネクサス・コスト6）
const MIKOTO = "BS33-X05" // 戦国姫 御琴（黄・スピリット・コスト7）
const SPARK = "BS32-080" // 妖雷スパーク（黄・マジック・コスト3・Sバースト・thenPay flash）
const BLUE_SBURST = "BS32-070" // 芙蓉の五重塔（青・ネクサス・Sバースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KYO).name === "戦国姫 京" && getCard(KYO).type === "spirit" && getCard(KYO).cost === 5, "KYOはBS33-048")
    assert(getCard(BAKERU).name === "戦国六武将バケルカッツェ" && getCard(BAKERU).type === "ultimate" && getCard(BAKERU).cost === 6, "BAKERUはBS33-049")
    assert(getCard(GARDEN).name === "姫たちの空中庭園" && getCard(GARDEN).type === "nexus" && getCard(GARDEN).cost === 6, "GARDENはBS33-069")
    assert(getCard(MIKOTO).name === "戦国姫 御琴" && getCard(MIKOTO).type === "spirit" && getCard(MIKOTO).cost === 7, "MIKOTOはBS33-X05")
    assert(getCard(SPARK).name === "妖雷スパーク" && getCard(SPARK).type === "magic", "SPARKはBS32-080")
    assert(getCard(BLUE_SBURST).name === "芙蓉の五重塔" && getCard(BLUE_SBURST).colors.includes("blue"), "BLUE_SBURSTはBS32-070")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setSoulCore(s: GameState, pid: PlayerId, loc: GameState["players"]["p1"]["soulCore"]): void {
    s.players[pid].soulCore = loc
}

console.log("=== 1a. F30 動く: BS33-048 048-1 手札/手元の両方から手元のバーストを選んでセット ===")
{
    const s = game("f30-both", true)
    s.players.p1.hand = [MIKOTO]
    s.players.p1.tegamoto = [GARDEN]
    resolveAction(s, "p1", null, { type: "setBurstFromHand", from: "handAndTegamoto", ask: true })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "手札と手元の両方に候補があるとoption選択が出る")
    assert(
        (s.pendingChoice?.options ?? []).includes("手札：戦国姫 御琴") && (s.pendingChoice?.options ?? []).includes("手元：姫たちの空中庭園"),
        "選択肢に手札と手元の両方が並ぶ",
    )
    handleAction(s, "p1", { type: "resolveChoice", option: "手元：姫たちの空中庭園" })
    assert(s.players.p1.burst === GARDEN && s.players.p1.tegamoto.length === 0 && s.players.p1.hand.length === 1, "手元のバーストがセットされ手札は残る")
}

console.log("=== 1b. F30 動かない: 候補が無い／断ったときはセットしない ===")
{
    const s1 = game("f30-empty", true)
    s1.players.p1.hand = [VANILLA]
    s1.players.p1.tegamoto = [VANILLA]
    resolveAction(s1, "p1", null, { type: "setBurstFromHand", from: "handAndTegamoto", ask: true })
    assert(s1.pendingChoice === null && s1.players.p1.burst === null, "候補が無ければ選択もセットもしない")

    const s2 = game("f30-decline", true)
    s2.players.p1.hand = [MIKOTO]
    s2.players.p1.tegamoto = [GARDEN]
    resolveAction(s2, "p1", null, { type: "setBurstFromHand", from: "handAndTegamoto", ask: true })
    assert(s2.pendingChoice !== null && s2.pendingChoice.optional === true, "ask:true はスキップできる")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.burst === null && s2.players.p1.hand.length === 1 && s2.players.p1.tegamoto.length === 1, "断ればセットしない")
}

console.log("=== 1c. F30 動く: BS33-048 048-2 トラッシュにソウルコア＋通常コアあり→通常コアだけライフへ ===")
{
    const s = game("f30-048-2-ok", false)
    put(s, "p1", KYO, 2) // Lv2
    s.players.p1.hand = []
    s.players.p1.tegamoto = [GARDEN]
    s.players.p1.life = 3
    s.players.p1.trashCores = 2 // 通常コア1＋ソウルコア1
    setSoulCore(s, "p1", { zone: "trash" })
    placeBurst(s, "p1", MIKOTO)
    // ライフ減少で MIKOTO のバースト発動 → 発動後に戦国姫 京 Lv2 が手元の GARDEN をセットしてトラッシュの通常コア1個をライフへ
    s.players.p1.life -= 1
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    assert(s.players.p1.burst === GARDEN && s.players.p1.tegamoto.length === 0, "手元のバーストがセットされる")
    assert(s.players.p1.life === 3 && s.players.p1.trashCores === 1 && s.players.p1.soulCore?.zone === "trash", "通常コア1個だけライフへ行きソウルコアはトラッシュに残る")
}

console.log("=== 1d. F30 + availableFromSource 動かない: トラッシュにソウルコアしか無ければ pay が成立しない ===")
{
    const s = game("f30-048-2-soulonly", false)
    put(s, "p1", KYO, 2) // Lv2
    s.players.p1.hand = []
    s.players.p1.tegamoto = [GARDEN]
    s.players.p1.life = 3
    s.players.p1.trashCores = 1 // ソウルコアのみ（通常コア0）
    setSoulCore(s, "p1", { zone: "trash" })
    placeBurst(s, "p1", MIKOTO)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    assert(s.players.p1.burst === null && s.players.p1.tegamoto.length === 1, "通常コアが無ければ pay 不成立でバーストもセットされない")
    assert(s.players.p1.life === 3 && s.players.p1.trashCores === 1 && s.players.p1.soulCore?.zone === "trash", "ライフもトラッシュのソウルコアも動かない")
}

console.log("=== 1e. BS33-048 048-2 動かない: 自身のバーストでLv2召喚されたときは発揮しない（Q5580） ===")
{
    const s = game("f30-048-self-summon", false)
    s.players.p1.hand = []
    s.players.p1.tegamoto = [GARDEN]
    s.players.p1.life = 3
    s.players.p1.trashCores = 2
    placeBurst(s, "p1", KYO)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    // 召喚された KYO を Lv2 に上げてから 048-1 の setBurstFromHand（ask:true）をスキップしても、048-2 は発揮しない
    const kyoInst = s.players.p1.field.spirits.find((sp) => sp.cardId === KYO)
    assert(kyoInst !== undefined, "戦国姫 京がバーストから召喚された")
    if (kyoInst) kyoInst.cores = 2
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "048-1 の setBurstFromHand 選択が出ている")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice === null, "自身のバーストで召喚された KYO の ownBurstActivated は発揮しない")
    assert(s.players.p1.life === 3 && s.players.p1.trashCores === 2, "ライフは増えない")
}

console.log("=== 2a. F31 動く: BS33-069 Lv2 お互いのアタックステップでバトル中の相手スピリットをBP-3000（BP0でも破壊されない） ===")
{
    const s = game("f31-ok", false)
    const garden = put(s, "p1", GARDEN, 1) // Lv2
    const oppAtk = put(s, "p2", VANILLA, 1) // BP1000
    const oppIdle = put(s, "p2", VANILLA, 1) // BP1000（バトル外）
    const oppUlt = put(s, "p2", BAKERU, 1) // アルティメット BP10000
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.battle = {
        attackerInstanceId: oppAtk.instanceId,
        blockerInstanceId: null,
        directed: false,
    }
    assert(effectiveBp(s, "p2", oppAtk) === 0, "バトル中の相手スピリットはBP-3000で0になる")
    assert(s.players.p2.field.spirits.includes(oppAtk), "BP0になっても破壊されない")
    assert(effectiveBp(s, "p2", oppIdle) === 1000, "バトルしていない相手スピリットはBPが変わらない")

    // 相手アルティメットがバトル中でも効かない
    s.battle = {
        attackerInstanceId: oppUlt.instanceId,
        blockerInstanceId: null,
        directed: false,
    }
    assert(effectiveBp(s, "p2", oppUlt) === 10000, "相手のアルティメットはBPが変わらない")

    // 自分ターンで相手がブロックしているときも効く
    const myAtk = put(s, "p1", VANILLA, 1)
    s.turnPlayer = "p1"
    s.battle = {
        attackerInstanceId: myAtk.instanceId,
        blockerInstanceId: oppAtk.instanceId,
        directed: false,
    }
    assert(effectiveBp(s, "p2", oppAtk) === 0, "ブロックしている相手スピリットもBP-3000される")

    // 2b 動かない: Lv1・メインステップ・場を離れたら効かない
    garden.cores = 0 // Lv1
    assert(effectiveBp(s, "p2", oppAtk) === 1000, "Lv1では効かない")
    garden.cores = 1 // Lv2に戻す
    s.phase = "main"
    assert(effectiveBp(s, "p2", oppAtk) === 1000, "メインステップでは効かない")
    s.phase = "attack"
    assert(effectiveBp(s, "p2", oppAtk) === 0, "アタックステップに戻すと再び効く")
    s.players.p1.field.nexuses = []
    assert(effectiveBp(s, "p2", oppAtk) === 1000, "場を離れたらBPは戻る")
}

console.log("=== 3a. F32 動く: BS33-X05 起導で『相手のスピリット1体』が相手のスピリットすべてに（アルティメットは対象外） ===")
{
    const s = game("f32-opp-spirits", false)
    const mikoto = put(s, "p1", MIKOTO, 3) // Lv2
    setSoulCore(s, "p1", { zone: "instance", instanceId: mikoto.instanceId })
    placeBurst(s, "p1", MIKOTO) // Sバースト：相手のスピリット1体をBP-10000しBP0破壊→召喚
    const oppSp1 = put(s, "p2", VANILLA, 1) // BP1000
    const oppSp2 = put(s, "p2", VANILLA, 1) // BP1000
    const oppUlt = put(s, "p2", BAKERU, 1) // アルティメット BP10000
    s.turnPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: mikoto.instanceId })
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ置かれる")
    assert(!s.players.p2.field.spirits.includes(oppSp1) && !s.players.p2.field.spirits.includes(oppSp2), "相手のスピリット2体ともBP-10000で破壊される")
    assert(s.players.p2.field.ultimates.includes(oppUlt) && effectiveBp(s, "p2", oppUlt) === 10000, "元の対象がスピリットなので相手のアルティメットは対象外のまま")
}

console.log("=== 3b. F32 動く: BS33-X05 起導で『自分のスピリット1体』も自分のスピリットすべてに ===")
{
    const s = game("f32-own-spirits", false)
    const mikoto = put(s, "p1", MIKOTO, 3) // Lv2
    const ally1 = put(s, "p1", VANILLA, 1)
    const ally2 = put(s, "p1", VANILLA, 1)
    setSoulCore(s, "p1", { zone: "instance", instanceId: mikoto.instanceId })
    placeBurst(s, "p1", GARDEN) // 黄のSバースト：自分のスピリット1体は破壊されない→配置
    s.turnPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: mikoto.instanceId })
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === GARDEN), "姫たちの空中庭園が配置された")
    destroySpirit(s, "p1", ally1.instanceId, "destroy")
    destroySpirit(s, "p1", ally2.instanceId, "destroy")
    assert(s.players.p1.field.spirits.includes(ally1) && s.players.p1.field.spirits.includes(ally2), "自分のスピリット2体とも破壊されない")
}

console.log("=== 3c. F32 動く: ソウルコア1個だけで消滅しても起導でSバーストが発動する ===")
{
    const s = game("f32-soul-vanish", false)
    const mikoto = put(s, "p1", MIKOTO, 1)
    s.timedEffects.push({
        content: [{ type: "level", set: 2 }],
        target: { kind: "instance", instanceId: mikoto.instanceId },
        until: "turn",
        ownerPid: "p1",
    })
    refreshLevelAsOverrides(s)
    setSoulCore(s, "p1", { zone: "instance", instanceId: mikoto.instanceId })
    placeBurst(s, "p1", MIKOTO)
    const oppSp1 = put(s, "p2", VANILLA, 1)
    const oppSp2 = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: mikoto.instanceId })
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ")
    assert(!s.players.p2.field.spirits.includes(oppSp1) && !s.players.p2.field.spirits.includes(oppSp2), "ソウルコア1個で消滅してもバーストは発動し相手2体とも破壊")
}

console.log("=== 3d. F32 単体検証: スピリット/アルティメット1体とスピリット/ネクサス1つ（Q5601・Q5603） ===")
{
    const spUlt = applyKidoTargetAll({ type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"] } })
    assert(
        spUlt.type === "destroy" && spUlt.all === true && Boolean(spUlt.filter?.kinds?.includes("spirit")) && Boolean(spUlt.filter?.kinds?.includes("ultimate")),
        "スピリット/アルティメット1体はスピリット/アルティメットすべてになる（Q5601）",
    )
    const spNex = applyKidoTargetAll({ type: "removeOneOfAnyType", mode: "destroy", types: ["spirit", "nexus"] })
    assert(spNex.type === "chooseActionMode" && spNex.modes.length === 2, "スピリット/ネクサス1つはモード選択に分かれる（Q5603）")
    if (spNex.type === "chooseActionMode") {
        const m0 = spNex.modes[0]!.actions[0]!
        const m1 = spNex.modes[1]!.actions[0]!
        assert(m0.type === "destroy" && m0.all === true, "スピリット側は相手のスピリットすべて")
        assert(m1.type === "removeOneOfAnyType" && m1.types?.length === 1 && m1.types[0] === "nexus", "ネクサス側は相手のネクサス1つのまま")
    }
}

console.log("=== 3e. F32 動かない: 青Sバーストは不可・Lv1は不可・thenPayフラッシュはすべてにならない（Q5602） ===")
{
    // 青のSバーストは宣言できない
    const s1 = game("f32-blue", false)
    const m1 = put(s1, "p1", MIKOTO, 3)
    setSoulCore(s1, "p1", { zone: "instance", instanceId: m1.instanceId })
    placeBurst(s1, "p1", BLUE_SBURST)
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: m1.instanceId })
    assert(s1.players.p1.burst === BLUE_SBURST && s1.players.p1.soulCore?.zone === "instance", "青のSバーストは御琴の起導で発動できない")

    // Lv1では発揮しない
    const s2 = game("f32-lv1", false)
    const m2 = put(s2, "p1", MIKOTO, 1) // Lv1
    setSoulCore(s2, "p1", { zone: "instance", instanceId: m2.instanceId })
    placeBurst(s2, "p1", MIKOTO)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: m2.instanceId })
    assert(s2.players.p1.burst === MIKOTO && s2.players.p1.soulCore?.zone === "instance", "Lv1では起導が発揮しない")

    // thenPay のフラッシュ効果の対象1体はすべてにならない（Q5602）
    const s3 = game("f32-thenpay", false)
    const m3 = put(s3, "p1", MIKOTO, 4) // ソウルコアを置いても3個でLv2（BP7000）維持
    const ally = put(s3, "p1", VANILLA, 1) // BP1000
    setSoulCore(s3, "p1", { zone: "instance", instanceId: m3.instanceId })
    placeBurst(s3, "p1", SPARK) // 黄Sバースト：2体BP-5000→thenPay flash「スピリット1体をBP+2000＆1ドロー」
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: m3.instanceId })
    const buffedCount = [m3, ally].filter((sp) => effectiveBp(s3, "p1", sp) === (sp === m3 ? 9000 : 3000)).length
    assert(buffedCount === 1, "thenPay のフラッシュ効果『スピリット1体をBP+2000』は1体だけ（すべてにならない・Q5602）")
}

console.log("すべてのチェックに合格しました 🎉（part1426）")
