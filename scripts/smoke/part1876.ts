// smoke パート1876（BS40 u13a：BS40-009 / BS40-067 / BS40-X01 / BS40-X05・F26・F32・【煌覚醒】）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    hasKeyword,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import { KEYWORD_REGISTRY } from "../../shared/keywords"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { kourinOriginCandidates } from "../../shared/rules/kourinOrigin"

const SEVEN = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト7・《煌臨：コスト4以上》）
const OBELISK = "BS40-067" // 紅きオベリスク（赤・コスト4・ネクサス）
const SHIN = "BS40-X01" // 煌龍皇シン・ジークフリード（赤・コスト9・《煌臨：コスト6以上》・【煌覚醒】）
const ALAFIEL = "BS40-X05" // 火の熾天使アラフィエル（黄・コスト9・ダブルシンボル・《煌臨：黄＆コスト6以上》）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MACH = "BS40-008" // 煌速龍マッハドラゴン（赤・コスト6・《煌臨：コスト3以上》）
const PIOSE = "BS39-XX02" // 光導神ゾディアック・ピオーズ（6色・コスト12・【煌臨中】相手の効果を受けない）
const WING = "BS40-091" // セイクリッドウィング（黄・コスト4・マジック）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SEVEN).name === "煌刃皇セブンソードタイガー" && getCard(SEVEN).cost === 7, "BS40-009")
    assert(getCard(OBELISK).name === "紅きオベリスク" && getCard(OBELISK).type === "nexus", "BS40-067")
    assert(getCard(SHIN).name === "煌龍皇シン・ジークフリード" && getCard(SHIN).cost === 9, "BS40-X01")
    assert(getCard(ALAFIEL).name === "火の熾天使アラフィエル" && getCard(ALAFIEL).symbol.length === 2, "BS40-X05")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
    assert(getCard(MACH).name === "煌速龍マッハドラゴン" && getCard(MACH).cost === 6, "BS40-008")
    assert(getCard(PIOSE).name === "光導神ゾディアック・ピオーズ" && getCard(PIOSE).colors.includes("yellow"), "BS39-XX02")
    assert(getCard(WING).name === "セイクリッドウィング" && getCard(WING).type === "magic", "BS40-091")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "BS24-058")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "yellow" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 10
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].trashCores = 0
        s.players[pid].trashCards = []
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// バトル中のフラッシュで優先権を p1 に渡し、use を実行する（part1874 の手本）
function inOwnFlash(s: GameState, use: () => string | null, autoResolve = true): string | null {
    const dummy = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "p1 が別スピリットでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1 に優先権")
    const err = use()
    if (autoResolve) {
        for (let i = 0; i < 8 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            const ans = pc.options !== undefined ? { option: pc.options[0]! } : pc.cardIndices !== undefined ? { cardIndex: pc.cardIndices[0]! } : { instanceId: pc.candidates[0]! }
            assert(handleAction(s, pc.pid, { type: "resolveChoice", ...ans }) === null, "選択に答える")
        }
    }
    if (!s.pendingChoice) {
        s.battle = null
        s.isFlashTiming = false
        s.flashCount = 0
        s.priorityPlayer = null as never
        s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== dummy)
        refreshLevelAsOverrides(s)
    }
    return err
}

console.log("=== 1. F9: 【煌覚醒】登録と【覚醒】との非包含（Q6443） ===")
{
    assert(KEYWORD_REGISTRY.koukakusei.label === "煌覚醒", "F9: koukakusei のラベル")
    assert(hasKeyword(SHIN, "koukakusei"), "F9: BS40-X01 は【煌覚醒】を持つ")
    assert(!hasKeyword(SHIN, "awaken"), "F9: 【覚醒】として扱わない")
}

console.log("=== 2. BS40-009 煌刃皇セブンソードタイガー（F26・e1/e2/e3） ===")
{
    // e1 + e2 動く（非対話）：《煌臨》して BP7000 以下破壊＋トラッシュの通常コアを置き、[ソウルコア]はトラッシュに残る
    const s = game("009-e1-e2-auto")
    const host = putSpirit(s, "p1", MACH, 3)
    const foe = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SEVEN]
    s.players.p1.trashCores = 3 // 通常コア3個（煌臨で[ソウルコア]が1個増えるので計4個になる）
    const err = inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }))
    assert(err === null, "009-e1: コスト4以上に煌臨できる")
    assert(host.cardId === SEVEN, "009-e1: 煌臨してセブンソードタイガーになる")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "009-e2: BP7000以下の相手スピリットが破壊される")
    assert(soulCoreInTrash(s.players.p1) && s.players.p1.trashCores === 1, "009-e2 F26: [ソウルコア]1個だけがトラッシュに残る")
    assert(host.cores === 6, "009-e2 F26: 通常コア3個が自分のスピリットに置かれた")

    // e2 動く（対話：interactiveTargets: true で2体に1個ずつ配分し、残り1個は置かずにキャンセルで終える）
    const s2 = game("009-e2-interactive", true)
    const a = putSpirit(s2, "p1", SEVEN, 1)
    const b = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.trashCores = 4 // 通常コア3個 + ソウルコア1個
    resolveAction(
        s2,
        "p1",
        a,
        { type: "placeCores", from: "trash", to: "spirit", count: "all", spread: true, upTo: true, excludeSoulCore: true },
        getCard(SEVEN).name,
        ["red"],
        "spirit",
    )
    assert(s2.pendingChoice !== null, "F26 対話: 1個目の置き先選択が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: a.instanceId }) === null, "F26 対話: 1個目を a に置く")
    assert(s2.pendingChoice !== null, "F26 対話: 2個目の置き先選択が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: b.instanceId }) === null, "F26 対話: 2個目を b に置く")
    assert(s2.pendingChoice !== null, "F26 対話: 3個目の置き先選択が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "F26 対話: 残りは置かずに終える")
    assert(s2.pendingChoice === null, "F26 対話: 選択が終了した")
    assert(a.cores === 2 && b.cores === 2, "F26 対話: 2体に1個ずつ配分された")
    assert(s2.players.p1.trashCores === 2 && soulCoreInTrash(s2.players.p1), "F26 対話: 残した通常コア1個と[ソウルコア]1個がトラッシュに残る")

    // e2 動かない：トラッシュに[ソウルコア]しか無ければ置かれない
    const s3 = game("009-e2-only-soul")
    const onlyHost = putSpirit(s3, "p1", SEVEN, 1)
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.trashCores = 1
    resolveAction(
        s3,
        "p1",
        onlyHost,
        { type: "placeCores", from: "trash", to: "spirit", count: "all", spread: true, upTo: true, excludeSoulCore: true },
        getCard(SEVEN).name,
        ["red"],
        "spirit",
    )
    assert(onlyHost.cores === 1 && s3.players.p1.trashCores === 1 && soulCoreInTrash(s3.players.p1), "F26 動かない: [ソウルコア]のみなら置かれない")

    // e3 動く／動かない：【煌臨中】Lv2以上で【煌臨中】の自分スピリットが相手の効果で手札・デッキに戻らない
    const s4 = game("009-e3-bounce")
    const seven = putSpirit(s4, "p1", SEVEN, 3) // Lv2
    seven.kourinOrigins = [MACH]
    const otherKourin = putSpirit(s4, "p1", SHIN, 1)
    otherKourin.kourinOrigins = [MACH]
    const plain = putSpirit(s4, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s4)
    resolveAction(s4, "p2", null, { type: "return", to: "deckBottom", all: true }, "相手デッキ戻し", ["white"], "magic")
    assert(s4.players.p1.field.spirits.some((x) => x.instanceId === seven.instanceId), "009-e3: 自身がデッキに戻らない")
    assert(s4.players.p1.field.spirits.some((x) => x.instanceId === otherKourin.instanceId), "009-e3: 別の【煌臨中】もデッキに戻らない")
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === plain.instanceId), "009-e3: 【煌臨中】でないスピリットは戻る")
    // 煌臨元が無くなると戻るようになる
    delete seven.kourinOrigins
    refreshLevelAsOverrides(s4)
    resolveAction(s4, "p2", null, { type: "return", to: "hand", all: true }, "相手手札戻し", ["white"], "magic")
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === otherKourin.instanceId), "009-e3 動かない: 発生源が【煌臨中】でなくなれば戻る")
}

console.log("=== 3. BS40-067 紅きオベリスク（e1/e2） ===")
{
    // e1 動く：このターン《煌臨》していればエンドステップに[ソウルコア]をリザーブへ置き赤コスト6以下スピリットを回収
    const s = game("067-e1-ok")
    putNexus(s, "p1", OBELISK, 0)
    s.kourinsThisTurn = { p1: [{ cardId: SEVEN }] }
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    s.players.p1.trashCards = [MACH]
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "067-e1: エンドステップへ")
    assert(soulCoreInReserve(s.players.p1), "067-e1: [ソウルコア]がリザーブに置かれた")
    assert(s.players.p1.hand.includes(MACH), "067-e1: 赤コスト6以下のスピリットカードを手札に戻した")

    // e1 動かない：このターン《煌臨》していなければ発揮しない
    const s2 = game("067-e1-no-kourin")
    putNexus(s2, "p1", OBELISK, 0)
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.trashCores = 1
    s2.players.p1.trashCards = [MACH]
    assert(handleAction(s2, "p1", { type: "endTurn" }) === null, "067-e1 動かない: エンドステップへ")
    assert(soulCoreInTrash(s2.players.p1) && !s2.players.p1.hand.includes(MACH), "067-e1 動かない: 未煌臨ターンは動かない")

    // e2 動く／動かない：Lv2・相手アタックステップのフラッシュで手札1枚破棄→シンボル2つ以上破壊（ターン1回）
    const s3 = game("067-e2-flash")
    s3.turnPlayer = "p2"
    const ob = putNexus(s3, "p1", OBELISK, 2) // Lv2
    const dbl = putSpirit(s3, "p2", ALAFIEL, 1) // シンボル2つ
    const sgl = putSpirit(s3, "p2", VANILLA, 1) // シンボル1つ
    s3.players.p1.hand = [VANILLA, MACH]
    assert(handleAction(s3, "p2", { type: "attack", instanceId: sgl.instanceId }) === null, "p2 アタックで p1 にフラッシュ優先権")
    assert(s3.priorityPlayer === "p1", "067-e2: p1 に優先権")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: ob.instanceId, effectId: "BS40-067-e2" }) === null, "067-e2: 起動成功")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === dbl.instanceId), "067-e2: シンボル2つ以上が破壊された")
    assert(s3.players.p1.hand.length === 1, "067-e2: 手札1枚が破棄された")
    // 同じターン2回目は不可（シンボル2つ以上の別個体がいても）
    putSpirit(s3, "p2", ALAFIEL, 1)
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p1 に優先権を戻す")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: ob.instanceId, effectId: "BS40-067-e2" }) !== null, "067-e2 動かない: ターン2回目は起動できない")
}

console.log("=== 4. BS40-X01 煌龍皇シン・ジークフリード（e1/e2/e3） ===")
{
    // e1：コスト6以上に煌臨でき、コスト1にはできない
    const s0 = game("X01-e1")
    const c6 = putSpirit(s0, "p1", MACH, 3)
    const c1 = putSpirit(s0, "p1", VANILLA, 3)
    s0.players.p1.hand = [SHIN]
    assert(inOwnFlash(s0, () => handleAction(s0, "p1", { type: "kourin", handIndex: 0, targetInstanceId: c1.instanceId })) !== null, "X01-e1 動かない: コスト1には煌臨できない")
    assert(inOwnFlash(s0, () => handleAction(s0, "p1", { type: "kourin", handIndex: 0, targetInstanceId: c6.instanceId })) === null, "X01-e1 動く: コスト6に煌臨できる")
    assert(c6.cardId === SHIN, "X01-e1: シン・ジークフリードになった")

    // e2 動く：アタック時に煌臨元1枚破棄で BP+10000 ＆ 相手スピリット1体を指定アタック
    const s = game("X01-e2-ok")
    const shin = putSpirit(s, "p1", SHIN, 1) // Lv1 BP11000
    shin.kourinOrigins = [MACH]
    const foe = putSpirit(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: shin.instanceId }) === null, "X01-e2: アタック宣言")
    assert((shin.kourinOrigins?.length ?? 0) === 0, "X01-e2: 煌臨元1枚を破棄した")
    assert(effectiveBp(s, "p1", shin) === 21000, "X01-e2: BP+10000 された")
    assert(s.battle?.directed === true && s.battle?.blockerInstanceId === foe.instanceId, "X01-e2: 相手スピリットを指定アタックしてブロック確定している")

    // e2 動かない：相手スピリットがいない（アルティメットだけ）なら発揮できない
    const s2 = game("X01-e2-no-target")
    const shin2 = putSpirit(s2, "p1", SHIN, 1)
    shin2.kourinOrigins = [MACH]
    putSpirit(s2, "p2", ULT, 3) // アルティメットのみ
    refreshLevelAsOverrides(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: shin2.instanceId }) === null, "X01-e2 動かない: アタック宣言")
    assert((shin2.kourinOrigins?.length ?? 0) === 1, "X01-e2 動かない: 対象がいなければ煌臨元を破棄しない")
    assert(effectiveBp(s2, "p1", shin2) === 11000, "X01-e2 動かない: BP も上がらない")

    // e3 動く：【煌臨中】Lv2以上・自分アタックステップのフラッシュ【煌覚醒】で[ソウルコア]を自身に置き、BP20000以下破壊＆回復
    const s3 = game("X01-e3-ok")
    const shin3 = putSpirit(s3, "p1", SHIN, 3, true) // Lv2・疲労
    shin3.kourinOrigins = [MACH]
    const foe3 = putSpirit(s3, "p2", ULT, 3) // BP6000 <= 20000
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.trashCores = 1
    refreshLevelAsOverrides(s3)
    const err3 = inOwnFlash(s3, () => handleAction(s3, "p1", { type: "activateAbility", instanceId: shin3.instanceId, effectId: "BS40-X01-e3" }))
    assert(err3 === null, "X01-e3: 【煌覚醒】起動成功")
    assert(soulCoreOnInstance(s3.players.p1, shin3.instanceId), "X01-e3: [ソウルコア]が自身に置かれた")
    assert(!s3.players.p2.field.ultimates.some((x) => x.instanceId === foe3.instanceId), "X01-e3: BP20000以下の相手アルティメットが破壊された")
    assert(!shin3.isRested, "X01-e3: 自身が回復した")

    // e3 動かない：【煌臨中】でないと起動できない
    const s4 = game("X01-e3-not-kourin")
    const shin4 = putSpirit(s4, "p1", SHIN, 3, true)
    s4.players.p1.soulCore = { zone: "trash" }
    s4.players.p1.trashCores = 1
    refreshLevelAsOverrides(s4)
    assert(inOwnFlash(s4, () => handleAction(s4, "p1", { type: "activateAbility", instanceId: shin4.instanceId, effectId: "BS40-X01-e3" })) !== null, "X01-e3 動かない: 【煌臨中】でないと起動できない")
}

console.log("=== 5. BS40-X05 火の熾天使アラフィエル（F32・e1/e2/e3・Q6455〜Q6457） ===")
{
    // e1 + e2 動く：黄コスト6以上（煌臨元1枚持ち）に煌臨→煌臨元2枚破棄で相手スピリット/アルティメット/ネクサスすべてデッキ下
    const s = game("X05-e1-e2-ok")
    const host = putSpirit(s, "p1", PIOSE, 3)
    host.kourinOrigins = [VANILLA] // これで煌臨後に煌臨元2枚になる
    const fSp = putSpirit(s, "p2", VANILLA, 1)
    const fUlt = putSpirit(s, "p2", ULT, 3)
    const fNex = putNexus(s, "p2", OBELISK, 0)
    s.players.p1.hand = [ALAFIEL]
    const err = inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }))
    assert(err === null, "X05-e1: 黄コスト6以上に煌臨できる")
    assert(host.cardId === ALAFIEL && (host.kourinOrigins?.length ?? 0) === 0, "X05-e2: 煌臨元2枚を破棄した")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === fSp.instanceId), "X05-e2: 相手スピリットがデッキ下に戻った")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === fUlt.instanceId), "X05-e2: 相手アルティメットがデッキ下に戻った")
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === fNex.instanceId), "X05-e2: 相手ネクサスがデッキ下に戻った")

    // e2 動かない：煌臨元が1枚しかなければ発揮できない
    const s2 = game("X05-e2-short")
    const host2 = putSpirit(s2, "p1", PIOSE, 3) // 煌臨元なし→煌臨後1枚
    const fSp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [ALAFIEL]
    assert(inOwnFlash(s2, () => handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId })) === null, "X05-e1: 煌臨自体は成立")
    assert((host2.kourinOrigins?.length ?? 0) === 1, "X05-e2 動かない: 煌臨元が2枚未満なら破棄されない")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === fSp2.instanceId), "X05-e2 動かない: 相手の場も戻らない")

    // e3 F32（Q6455〜Q6457）
    const s3 = game("X05-e3-q6455-q6457")
    const alafiel = putSpirit(s3, "p1", ALAFIEL, 3) // Lv3
    alafiel.kourinOrigins = [PIOSE]
    const piose = putSpirit(s3, "p1", PIOSE, 3) // 【煌臨中】自身で「相手の効果を受けない」持ち
    piose.kourinOrigins = [VANILLA]
    const ownOther = putSpirit(s3, "p1", VANILLA, 1)
    const oppKourin = putSpirit(s3, "p2", MACH, 1) // 《煌臨》を持つ相手のスピリット
    const oppNormal = putSpirit(s3, "p2", VANILLA, 1) // 《煌臨》を持たない相手のスピリット
    refreshLevelAsOverrides(s3)

    // Q6455: 自分のスピリット・マジックの効果を受けない（アラフィエル自身の効果は受ける）
    assert(
        boardResistanceAgainst(s3, "p1", piose, { op: "other", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: ownOther.instanceId, sourceCardId: ownOther.cardId }) !== null,
        "Q6455: 自分の他スピリットの効果を受けない",
    )
    assert(
        boardResistanceAgainst(s3, "p1", piose, { op: "other", scope: "targeted", actorPid: "p1", sourceType: "magic", sourceCardId: WING }) !== null,
        "Q6455: 自分のマジックの効果を受けない",
    )
    assert(
        boardResistanceAgainst(s3, "p1", piose, { op: "other", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: alafiel.instanceId, sourceCardId: alafiel.cardId }) === null,
        "X05-e3: アラフィエル自身の効果は受ける",
    )

    // Q6456: BS40-091 セイクリッドウィングで【煌臨中】スピリットの煌臨元カードを召喚できない
    const wingCands = kourinOriginCandidates(
        s3,
        "p1",
        null,
        undefined,
        { from: "kourinOrigin", host: "ownAll", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" },
        { to: "summonFree", exhausted: false, skipOnSummon: false },
        "magic",
        undefined,
    )
    assert(wingCands.length === 0, "Q6456: セイクリッドウィングで煌臨元カードを召喚できない")

    // Q6457 前半: ゾディアック・ピオーズ自身の効果も受けないため、アタック時に煌臨元カードを破棄できない
    const selfOriginCands = kourinOriginCandidates(
        s3,
        "p1",
        piose,
        undefined,
        { from: "kourinOrigin", host: "self", pick: {}, count: { kind: "exact", count: 1 }, position: "choose" },
        { to: "trash" },
        "spirit",
        piose.instanceId,
    )
    assert(selfOriginCands.length === 0, "Q6457 前半: ピオーズ自身の効果も受けず煌臨元を破棄できない")

    // Q6457 後半: ピオーズ自身の「相手の効果を受けない」があっても、相手の《煌臨》を持つスピリットの効果は受ける（持たない相手スピリットの効果は受けない）
    assert(
        boardResistanceAgainst(s3, "p1", piose, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceInstanceId: oppKourin.instanceId, sourceCardId: oppKourin.cardId }) === null,
        "Q6457 後半: 相手の《煌臨》を持つスピリットの効果は受ける",
    )
    assert(
        boardResistanceAgainst(s3, "p1", piose, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceInstanceId: oppNormal.instanceId, sourceCardId: oppNormal.cardId }) !== null,
        "Q6457 後半: 相手の《煌臨》を持たないスピリットの効果は受けない",
    )

    // 動かない：アラフィエルが Lv2 以下になると耐性が消える
    alafiel.cores = 2
    refreshLevelAsOverrides(s3)
    assert(
        boardResistanceAgainst(s3, "p1", piose, { op: "other", scope: "targeted", actorPid: "p1", sourceType: "magic", sourceCardId: WING }) === null,
        "X05-e3 動かない: Lv2以下では自分のマジックの効果を受ける",
    )
    assert(
        boardResistanceAgainst(s3, "p1", piose, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceInstanceId: oppKourin.instanceId, sourceCardId: oppKourin.cardId }) !== null,
        "X05-e3 動かない: Lv2以下ではピオーズ自身の耐性が戻り相手の《煌臨》持ちの効果も受けなくなる",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1876）")
