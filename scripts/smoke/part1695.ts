// smoke パート1695（#1690 SD36 u02：N1 summonTriggersAsAttackGrant・F3 fireSoulDrives pick。SD36_PLAN_*.md、Q19756〜Q19759・Q19764〜Q19768）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const KRIKETSU = "SD36-004" // 邪神官クリケッツ（緑・アルティメット・コスト4）
const BRAM = "SD36-X02" // 獄炎の四魔卿ブラム・ザンド（赤・アルティメット・コスト8）
const EMERALD = "BS01-063" // エメラルドシーザー（緑・スピリット・コスト4・召喚時：相手1体疲労）
const GOSEI = "BS32-048" // 五聖童子（青・スピリット・『召喚時』効果を持つスピリットすべての効果は発揮されない）
const BAKERU = "BS33-049" // 戦国六武将バケルカッツェ（黄・アルティメット・ソウルドライブLv3-5：ライフが6になる）
const SENRYU = "BS33-X04" // 戦国六武将センリュウカク（白・アルティメット・ソウルドライブLv4-5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KRIKETSU).name === "邪神官クリケッツ" && getCard(KRIKETSU).type === "ultimate" && getCard(KRIKETSU).colors[0] === "green", "KRIKETSUは緑アルティメット")
    assert(getCard(BRAM).name === "獄炎の四魔卿ブラム・ザンド" && getCard(BRAM).type === "ultimate", "BRAMはアルティメット")
    assert(getCard(EMERALD).name === "エメラルドシーザー" && getCard(EMERALD).type === "spirit" && getCard(EMERALD).colors[0] === "green" && getCard(EMERALD).effect.includes("『このスピリットの召喚時』"), "EMERALDは緑の召喚時疲労スピリット")
    assert(getCard(GOSEI).name === "五聖童子" && getCard(GOSEI).effect.includes("『このスピリットの召喚時』効果を持つスピリットすべての効果は発揮されない"), "GOSEIは召喚時効果持ちを止める")
    assert(getCard(BAKERU).name === "戦国六武将バケルカッツェ" && getCard(BAKERU).type === "ultimate" && getCard(BAKERU).effect.includes("自分のライフが6になる"), "BAKERUはソウルドライブでライフ6")
    assert(getCard(SENRYU).name === "戦国六武将センリュウカク" && getCard(SENRYU).type === "ultimate", "SENRYUはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effect === "", "VANILLAはバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    if (withSoul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N1 動く：Lv4クリケッツの自分のターン、緑スピリットの召喚時は召喚で発揮せずアタックで発揮する（五聖童子にも止められない） ===")
{
    const s = game("n1-ok")
    putUltimate(s, "p1", KRIKETSU, 3) // Lv4
    const vanilla = putSpirit(s, "p2", VANILLA, 1)
    const gosei = putSpirit(s, "p2", GOSEI, 1)
    s.players.p1.hand = [EMERALD]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "エメラルドシーザーを召喚")
    assert(!vanilla.isRested && !gosei.isRested, "召喚時には疲労効果が発揮しない（Q19756）")
    const emerald = s.players.p1.field.spirits.find((i) => i.cardId === EMERALD)!
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: emerald.instanceId }) === null, "エメラルドシーザーがアタック")
    assert(vanilla.isRested || gosei.isRested, "アタック時に召喚時効果が発揮し、五聖童子にも止められない（Q19757・Q19758）")
}

console.log("=== 2. N1 動かない：クリケッツLv3では変更されず、召喚時に発揮する ===")
{
    const s = game("n1-ng")
    putUltimate(s, "p1", KRIKETSU, 1) // Lv3
    const vanilla = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [EMERALD]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "エメラルドシーザーを召喚")
    assert(vanilla.isRested, "Lv3では召喚時に疲労効果が発揮する")
}

console.log("=== 3. F3 動く：Lv5ブラム・ザンドのソウルドライブ後、Lvを満たす自分のソウルドライブ1つ（自身含む）を選んで発揮させる ===")
{
    const s = game("f3-ok", true)
    s.players.p1.life = 3
    const bram = putUltimate(s, "p1", BRAM, 6, true) // Lv5・ソウルコアあり（除外後もLv5を保つ）
    const bakeru = putUltimate(s, "p1", BAKERU, 1) // Lv3・ソウルドライブLv3-5
    const senryu = putUltimate(s, "p1", SENRYU, 1) // Lv3・ソウルドライブLv4-5（Lv不足）
    const vanilla = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: bram.instanceId }) === null, "ブラム・ザンドがアタック")
    const confirmOpt = s.pendingChoice?.options?.find((o) => o.includes("発動") || o.includes("使う") || o.includes("はい"))
    assert(confirmOpt !== undefined, "ソウルドライブ発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: confirmOpt! }) === null, "ソウルドライブを発動")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === vanilla.instanceId), "相手スピリットすべてが破壊された")
    assert(s.pendingChoice?.kind === "target", "発揮させるソウルドライブの選択待ちが出る")
    assert(s.pendingChoice?.candidates.includes(bram.instanceId) === true, "自身も候補に含まれる（Q19764）")
    assert(s.pendingChoice?.candidates.includes(bakeru.instanceId) === true, "Lvを満たすバケルカッツェが候補")
    assert(s.pendingChoice?.candidates.includes(senryu.instanceId) === false, "Lv不足のセンリュウカクは候補でない（Q19766）")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: bakeru.instanceId }) === null, "バケルカッツェのソウルドライブを選ぶ")
    assert(s.players.p1.life === 6, "選んだソウルドライブが[ソウルコア]除外なしで発揮しライフが6になった（Q19765）")
    assert((s.players.p1.usedOncePerGameNames ?? []).includes(getCard(BRAM).name), "ゲームに1回の使用が記録された")
}

console.log("=== 4. F3 動かない：同名でゲーム中に1回使った後は、ソウルドライブ後にもう1つ発揮させない ===")
{
    const s = game("f3-ng", true)
    s.players.p1.life = 3
    s.players.p1.usedOncePerGameNames = [getCard(BRAM).name] // 同名の2体目／2回目の状態
    const bram = putUltimate(s, "p1", BRAM, 6, true) // Lv5（除外後もLv5を保つ）
    putUltimate(s, "p1", BAKERU, 1)
    const vanilla = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: bram.instanceId }) === null, "ブラム・ザンドがアタック")
    const confirmOpt = s.pendingChoice?.options?.find((o) => o.includes("発動") || o.includes("使う") || o.includes("はい"))
    assert(confirmOpt !== undefined, "ソウルドライブ発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: confirmOpt! }) === null, "ソウルドライブを発動")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === vanilla.instanceId), "ソウルドライブ自体は発揮する")
    assert(s.pendingChoice?.kind !== "target", "もう1つのソウルドライブ選択は出ない（Q19767・Q19768）")
    assert(s.players.p1.life === 3, "バケルカッツェのソウルドライブは発揮していない")
}

console.log("すべてのチェックに合格しました 🎉（part1695）")
