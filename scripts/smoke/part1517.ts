// smoke パート1517（BSC20_24 u32：F43 異なるチーム名の自分のスピリット数カウンタ ownDistinctTeamSpirits）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countAuraCounter, instanceSymbolCount, ownDistinctTeamSpiritCount } from "../../shared/rules"
import { attachBrave, countEffectCounter } from "../../server/src/logic/EffectModules"

const GANTAN = "BSC23-039" // シャイニング・ガンタン（黄・スピリット・コスト6・チーム無し）
const MONAKA = "BSC23-036" // 戦国姫 萌菜可（黄・スピリット・コスト4・百華繚乱/プリティアニマルズ）
const YUZUKI = "BSC23-037" // 戦国姫 由月（黄・スピリット・コスト6・百華繚乱）
const RABY = "BSC23-001" // ［うさみみジャンプ］ラビィ・ダーリン（黄・スピリット・コスト4・シャイニーハーツ）
const PENTAN_BRAVE = "BSC16-031" // きぐるみペンタン（黄・ブレイヴ・合体時【シャイニーハーツ】【アブソリューツ】付与）
const ULT_RAQUEL = "BSC18-035" // ［アルティメットスタイル］ラクェル（黄・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・チーム無し）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GANTAN).name === "シャイニング・ガンタン" && getCard(GANTAN).type === "spirit", "GANTANはシャイニング・ガンタン")
    assert(getCard(MONAKA).name === "戦国姫 萌菜可" && getCard(MONAKA).team?.length === 2, "MONAKAは2チーム持ち")
    assert(getCard(YUZUKI).name === "戦国姫 由月" && getCard(YUZUKI).team?.[0] === "百華繚乱", "YUZUKIは百華繚乱")
    assert(getCard(RABY).name === "［うさみみジャンプ］ラビィ・ダーリン" && getCard(RABY).team?.[0] === "シャイニーハーツ", "RABYはシャイニーハーツ")
    assert(getCard(PENTAN_BRAVE).name === "きぐるみペンタン" && getCard(PENTAN_BRAVE).type === "brave", "PENTAN_BRAVEはきぐるみペンタン")
    assert(getCard(ULT_RAQUEL).name === "［アルティメットスタイル］ラクェル" && getCard(ULT_RAQUEL).type === "ultimate", "ULT_RAQUELはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    if (soul) {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

function toAttackStep(s: GameState): void {
    while (s.phase !== "attack") handleAction(s, "p1", { type: "nextPhase" })
}

console.log("=== 1. 動く場面：異なるチーム3体（2チーム持ちの最大マッチング＋チーム無し混在）でBP+15000・黄シンボル+3 ===")
{
    const s = game("distinct-3")
    const gantan = put(s, "p1", GANTAN, 3, true) // Lv2(BP7000)・ソウルコアあり・チーム無し
    put(s, "p1", YUZUKI, 1) // 百華繚乱
    put(s, "p1", MONAKA, 1) // 百華繚乱 / プリティアニマルズ（百華繚乱が被るのでプリティアニマルズに割り当て）
    put(s, "p1", RABY, 1) // シャイニーハーツ
    put(s, "p1", VANILLA, 1) // チーム無し（数えない）

    assert(ownDistinctTeamSpiritCount(s, "p1") === 3, "異なるチーム数は3（2チーム持ちをプリティアニマルズへ割り当て）")
    assert(countAuraCounter(s, "p1", "ownDistinctTeamSpirits", gantan) === 3, "AuraCounter も3")
    assert(countEffectCounter(s, "p1", "p2", gantan, "ownDistinctTeamSpirits") === 3, "EffectCounter も3")
    assert(effectiveBp(s, "p1", gantan) === 7000, "アタック前はBP上昇しない")
    assert(instanceSymbolCount(gantan) === 1, "アタック前はシンボル追加しない")

    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: gantan.instanceId })
    assert(effectiveBp(s, "p1", gantan) === 22000, "アタック中はBP+15000で22000")
    assert(instanceSymbolCount(gantan) === 4, "アタック中は黄シンボル+3で計4")

    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 1, `4シンボルでライフ5→1 (実際=${s.players.p2.life})`)
    assert(effectiveBp(s, "p1", gantan) === 7000, "バトル終了後はBP7000に戻る")
    assert(instanceSymbolCount(gantan) === 1, "バトル終了後はシンボル1に戻る")
}

console.log("=== 2. 動く場面：2チーム持ち1体単独なら1体分（Q11846） ===")
{
    const s = game("dual-single")
    const gantan = put(s, "p1", GANTAN, 3, true)
    put(s, "p1", MONAKA, 1) // 百華繚乱 / プリティアニマルズ

    assert(ownDistinctTeamSpiritCount(s, "p1") === 1, "2チーム持ち1体だけなら1体分")
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: gantan.instanceId })
    assert(effectiveBp(s, "p1", gantan) === 12000, "BP+5000で12000")
    assert(instanceSymbolCount(gantan) === 2, "黄シンボル+1で計2")
}

console.log("=== 3. 動く場面：grantTeams による付与チームも数える ===")
{
    const s = game("grant-teams")
    const gantan = put(s, "p1", GANTAN, 3, true) // Lv2(BP7000)
    put(s, "p1", RABY, 1) // シャイニーハーツ
    const brave = createInstance(PENTAN_BRAVE, s.turn, 0)
    attachBrave(s, "p1", gantan, brave) // 合体時BP+5000・黄+1・【シャイニーハーツ】【アブソリューツ】付与
    refreshLevelAsOverrides(s)

    assert(ownDistinctTeamSpiritCount(s, "p1") === 2, "付与2チーム＋シャイニーハーツで最大2体分")
    toAttackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: gantan.instanceId })
    assert(effectiveBp(s, "p1", gantan) === 22000, "7000 + ブレイヴ5000 + 2体分10000 = 22000")
    assert(instanceSymbolCount(gantan) === 4, `1 + ブレイヴ1 + 2体分2 = 4 (実際=${instanceSymbolCount(gantan)})`)
}

console.log("=== 4. 動かない場面：ソウルコア無し・Lv1・チーム無しのみ・アルティメット除外 ===")
{
    // 4a. ソウルコア無し
    const sNoSoul = game("no-soul")
    const g1 = put(sNoSoul, "p1", GANTAN, 3, false)
    put(sNoSoul, "p1", YUZUKI, 1)
    put(sNoSoul, "p1", MONAKA, 1)
    put(sNoSoul, "p1", RABY, 1)
    toAttackStep(sNoSoul)
    handleAction(sNoSoul, "p1", { type: "attack", instanceId: g1.instanceId })
    assert(effectiveBp(sNoSoul, "p1", g1) === 7000, "ソウルコア無しではBP上昇しない")
    assert(instanceSymbolCount(g1) === 1, "ソウルコア無しではシンボル追加しない")

    // 4b. Lv1（ソウルコアあり）
    const sLv1 = game("lv1")
    const g2 = put(sLv1, "p1", GANTAN, 1, true)
    put(sLv1, "p1", YUZUKI, 1)
    put(sLv1, "p1", RABY, 1)
    toAttackStep(sLv1)
    handleAction(sLv1, "p1", { type: "attack", instanceId: g2.instanceId })
    assert(effectiveBp(sLv1, "p1", g2) === 5000, "Lv1ではBP上昇しない")
    assert(instanceSymbolCount(g2) === 1, "Lv1ではシンボル追加しない")

    // 4c. チーム無しスピリットのみ＋アルティメットは数えない
    const sNoTeam = game("no-team-and-ult")
    const g3 = put(sNoTeam, "p1", GANTAN, 3, true)
    put(sNoTeam, "p1", VANILLA, 1)
    const ult = createInstance(ULT_RAQUEL, sNoTeam.turn, 1)
    ult.teamsAsContinuous = ["テストチーム"]
    sNoTeam.players.p1.field.ultimates.push(ult)
    assert(ownDistinctTeamSpiritCount(sNoTeam, "p1") === 0, "チーム無しスピリットとアルティメットは数えない")
    toAttackStep(sNoTeam)
    handleAction(sNoTeam, "p1", { type: "attack", instanceId: g3.instanceId })
    assert(effectiveBp(sNoTeam, "p1", g3) === 7000, "0体分なのでBP上昇しない")
    assert(instanceSymbolCount(g3) === 1, "0体分なのでシンボル追加しない")
}

console.log("すべてのチェックに合格しました 🎉（part1517）")
