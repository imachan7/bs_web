// smoke パート1463（BS34 u09：F14 pay 成立判定の拡張・F15 familyGrant の selfHasSoulCore 条件）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { canPayResolve } from "../../server/src/logic/actions/pay"

const USSON = "BS34-021" // 側近衆ウッソン（緑・スピリット・コスト2）
const OTONOSAMA = "BS34-026" // オトノサマ（緑・スピリット・コスト5）
const TENSEI = "BS33-029" // 戦国六武将テンセイ（緑・アルティメット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const FLASH_MAGIC = "BS01-117" // ダブルドロー（赤・マジック・メイン＋フラッシュ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(USSON).name === "側近衆ウッソン" && getCard(USSON).type === "spirit" && getCard(USSON).colors.includes("green"), "USSONは側近衆ウッソン")
    assert(getCard(OTONOSAMA).name === "オトノサマ" && getCard(OTONOSAMA).type === "spirit" && getCard(OTONOSAMA).colors.includes("green"), "OTONOSAMAはオトノサマ")
    assert(getCard(TENSEI).name === "戦国六武将テンセイ" && getCard(TENSEI).type === "ultimate" && getCard(TENSEI).colors.includes("green"), "TENSEIは戦国六武将テンセイ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(FLASH_MAGIC).name === "ダブルドロー" && getCard(FLASH_MAGIC).type === "magic", "FLASH_MAGICはダブルドロー")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function runOpponentAttackBlockedBy(s: GameState, attackerId: string, blockerId: string): void {
    s.turnPlayer = "p2"
    s.phase = "attack"
    const run = (pid: PlayerId, act: Parameters<typeof handleAction>[2]): void => {
        const res = handleAction(s, pid, act)
        assert(res === null, `操作エラー(${pid} ${act.type}): ${res ?? ""}`)
    }
    run("p2", { type: "attack", instanceId: attackerId })
    for (let i = 0; i < 4 && s.isFlashTiming; i++) {
        run(s.priorityPlayer, { type: "pass" })
    }
    run("p1", { type: "block", instanceId: blockerId })
    for (let i = 0; i < 4 && s.isFlashTiming; i++) {
        run(s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. F14 消滅判定（動く）：BS34-021-2 テンセイあり・Lv2・コア4個（SC含む）の緑アルティメットが回復 ===")
{
    const s = game("f14_vanish_ok")
    putSpirit(s, "p1", USSON, 2) // Lv2
    const tensei = putUltimate(s, "p1", TENSEI, 4)
    s.players.p1.soulCore = { zone: "instance", instanceId: tensei.instanceId }
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)

    runOpponentAttackBlockedBy(s, oppAtk.instanceId, tensei.instanceId)

    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === tensei.instanceId), "テンセイは場に残る")
    assert(tensei.cores === 1, `コア3個をトラッシュに置き残り1個になる（実際:${tensei.cores}）`)
    assert(s.players.p1.trashCores === 3, `トラッシュに3個置かれる（実際:${s.players.p1.trashCores}）`)
    assert(tensei.isRested === false, "バトル終了時に回復する")
}

console.log("=== 2. F14 消滅判定（動かない）：コア3個ちょうどで置くと消滅する場合は払えず回復しない ===")
{
    const s = game("f14_vanish_ng")
    putSpirit(s, "p1", USSON, 2) // Lv2
    const tensei = putUltimate(s, "p1", TENSEI, 3) // 3個除くと維持コア1未満で消滅
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)

    runOpponentAttackBlockedBy(s, oppAtk.instanceId, tensei.instanceId)

    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === tensei.instanceId), "不発のためテンセイは消滅せず場に残る")
    assert(tensei.cores === 3, `コストを払わないためコア3個のまま（実際:${tensei.cores}）`)
    assert(s.players.p1.trashCores === 0, `トラッシュは増えない（実際:${s.players.p1.trashCores}）`)
    assert(tensei.isRested === true, "回復せず疲労状態のまま")
}

console.log("=== 3. F14 magicFreeUseFromHandOrTegamoto（動く）：手札にフラッシュマジックありで pay 成立 ===")
{
    const s = game("f14_magic_ok")
    const self = putSpirit(s, "p1", USSON, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: self.instanceId }
    s.players.p1.hand = [FLASH_MAGIC]
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.battle = { attackerInstanceId: self.instanceId, blockerInstanceId: opp.instanceId, directed: false }

    const thenAct: EffectAction = { type: "magicFreeUseFromHandOrTegamoto", handOnly: true }
    const payAct: EffectAction = {
        type: "pay",
        cost: { type: "moveSoulCore", from: "self", to: "trash" },
        then: thenAct,
    }
    assert(canPayResolve(s, "p1", self, thenAct, ["green"], "spirit") === true, "手札にフラッシュマジックがあれば canPayResolve は真")

    resolveAction(s, "p1", self, payAct)
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "ソウルコアがトラッシュに置かれる")
    assert(!s.players.p1.hand.includes(FLASH_MAGIC), "手札のマジックが使用された")
    assert(s.players.p1.trashCards.includes(FLASH_MAGIC), "使用されたマジックがトラッシュにある")
}

console.log("=== 4. F14 magicFreeUseFromHandOrTegamoto（動かない）：手札に使えるマジックが無ければ不発（手元のみ＋handOnly） ===")
{
    const s = game("f14_magic_ng")
    const self = putSpirit(s, "p1", USSON, 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: self.instanceId }
    s.players.p1.hand = [VANILLA] // マジックなし
    s.players.p1.tegamoto = [FLASH_MAGIC] // 手元のみ（handOnly:true なので対象外）
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.battle = { attackerInstanceId: self.instanceId, blockerInstanceId: opp.instanceId, directed: false }

    const thenAct: EffectAction = { type: "magicFreeUseFromHandOrTegamoto", handOnly: true }
    const payAct: EffectAction = {
        type: "pay",
        cost: { type: "moveSoulCore", from: "self", to: "trash" },
        then: thenAct,
    }
    assert(canPayResolve(s, "p1", self, thenAct, ["green"], "spirit") === false, "handOnly:true で手札にマジックが無ければ canPayResolve は偽")

    resolveAction(s, "p1", self, payAct)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === self.instanceId, "不発のためソウルコアは支払われず残る")
    assert(s.players.p1.tegamoto.includes(FLASH_MAGIC), "手元のマジックは使われない")
}

console.log("=== 5. F15 familyGrant selfHasSoulCore（動く）：ソウルコアが置かれているオトノサマは系統「主君」を持つ ===")
{
    const s = game("f15_ok")
    const otonosama = putSpirit(s, "p1", OTONOSAMA, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: otonosama.instanceId }

    assert(spiritHasFamily(s, "p1", otonosama, "殻人") === true, "元の系統「殻人」を持つ")
    assert(spiritHasFamily(s, "p1", otonosama, "主君") === true, "ソウルコアが置かれているので系統「主君」を得る")
}

console.log("=== 6. F15 familyGrant selfHasSoulCore（動かない）：リザーブや同名の別個体にソウルコアがあるときは持たない ===")
{
    const s = game("f15_ng")
    const otonosamaA = putSpirit(s, "p1", OTONOSAMA, 1)
    const otonosamaB = putSpirit(s, "p1", OTONOSAMA, 1)
    s.players.p1.soulCore = { zone: "reserve" }

    assert(spiritHasFamily(s, "p1", otonosamaA, "主君") === false, "リザーブにソウルコアがあるときは「主君」を持たない")

    s.players.p1.soulCore = { zone: "instance", instanceId: otonosamaA.instanceId }
    assert(spiritHasFamily(s, "p1", otonosamaA, "主君") === true, "ソウルコアを置いた個体Aは「主君」を持つ")
    assert(spiritHasFamily(s, "p1", otonosamaB, "主君") === false, "同名の別個体Bにはソウルコアが無いため「主君」を持たない")
}

console.log("=== 7. BS34-021-1 召喚条件無視（u01 F1）：ライフ5でもソウルコアを召喚コストに含めてテンセイを召喚できる ===")
{
    const s = game("usson_f1_ok")
    s.players.p1.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    putSpirit(s, "p1", USSON, 1)
    s.players.p1.hand = [TENSEI]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 3, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコアをコストに含めて召喚できる（実際:${err ?? ""}）`)
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === TENSEI), "戦国六武将テンセイが召喚された")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "コストに使ったソウルコアはトラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part1463）")
