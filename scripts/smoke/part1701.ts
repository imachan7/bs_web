// smoke パート1701（SD33 u02：F1 costMod.minOriginalCost／F2 anySpiritVanished vanishedBy:"opponentEffect"／N1 【走破】souha・effectGrant soulCoreIn・atBattleEnd requireGrantActive。SD33_PLAN_red.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    effectiveCost,
} from "./helpers"
import { drawStepBonusFor } from "../../server/src/logic/EffectModules"
import type { GameState, PlayerId } from "./helpers"

const SHA = "SD33-010" // 十二神皇の社（赤・ネクサス・コスト3）
const TSUMETO = "SD33-011" // 獣王の爪痕谷（赤・ネクサス・コスト4）
const EMPEROR_FLAME = "SD33-013" // エンペラーフレイム（赤・マジック・コスト4）
const EXECEED = "SD33-X01" // 午の十二神皇エグゼシード（赤・スピリット・コスト8・神皇/皇獣・シンボル2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST7_SPIRIT = "BS39-X03" // 超・十二神皇ゲイル・フェニックスZ（緑・コスト7）
const KOUJU = "BS35-001" // ツノマウス（赤・コスト1・皇獣）
const JUKKAN = "BS35-005" // （赤・十冠/皇獣・シンボル1）
const POISON_SHOOT = "BS01-129" // ポイズンシュート（紫・フラッシュ・コア1個除去）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHA).name === "十二神皇の社" && getCard(SHA).type === "nexus", "SD33-010は十二神皇の社")
    assert(getCard(TSUMETO).name === "獣王の爪痕谷" && getCard(TSUMETO).type === "nexus", "SD33-011は獣王の爪痕谷")
    assert(getCard(EMPEROR_FLAME).name === "エンペラーフレイム" && getCard(EMPEROR_FLAME).type === "magic", "SD33-013はエンペラーフレイム")
    assert(getCard(EXECEED).name === "午の十二神皇エグゼシード" && getCard(EXECEED).cost === 8, "SD33-X01はコスト8のエグゼシード")
    assert(getCard(COST7_SPIRIT).cost === 7 && getCard(COST7_SPIRIT).type === "spirit", "COST7_SPIRITはコスト7のスピリット")
    assert(getCard(KOUJU).family.includes("皇獣"), "KOUJUは皇獣を持つ")
    assert(getCard(JUKKAN).family.includes("十冠"), "JUKKANは十冠を持つ")
    assert(getCard(POISON_SHOOT).name === "ポイズンシュート", "POISON_SHOOTはポイズンシュート")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passBoth(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

console.log("=== 1. F1: SD33-010 minOriginalCost=8 動く（累積＋軽減） ===")
{
    const s = game("f1-ok")
    s.turnPlayer = "p1"
    s.phase = "main"
    putNexus(s, "p1", SHA, 0)
    // コスト8 → -1(社1) → 7、さらに赤シンボル1で軽減 → 6
    assert(effectiveCost(s, "p1", getCard(EXECEED)) === 6, `社1つでコスト8→6になる (実際:${effectiveCost(s, "p1", getCard(EXECEED))})`)
    putNexus(s, "p1", SHA, 0)
    // コスト8 → -2(社2) → 6、さらに赤シンボル2で軽減 → 4（Q24198）
    assert(effectiveCost(s, "p1", getCard(EXECEED)) === 4, `社2つでコスト8→4になる (実際:${effectiveCost(s, "p1", getCard(EXECEED))})`)
    s.players.p1.hand = [EXECEED]
    s.players.p1.reserve = 5
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `社2つで4コスト払い召喚できる (err:${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === EXECEED), "召喚されたエグゼシードが場にいる")
}

console.log("=== 2. F1: SD33-010 minOriginalCost=8 動かない（コスト7／相手ターン／アタックステップ） ===")
{
    const s = game("f1-ng")
    s.turnPlayer = "p1"
    s.phase = "main"
    putNexus(s, "p1", SHA, 0)
    assert(effectiveCost(s, "p1", getCard(COST7_SPIRIT)) === 7, `コスト7は-1されない (実際:${effectiveCost(s, "p1", getCard(COST7_SPIRIT))})`)
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(EXECEED)) === 7, `アタックステップでは-1されない (実際:${effectiveCost(s, "p1", getCard(EXECEED))})`)
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(effectiveCost(s, "p1", getCard(EXECEED)) === 7, `相手ターンでは-1されない (実際:${effectiveCost(s, "p1", getCard(EXECEED))})`)
}

console.log("=== 3. F2: SD33-011 vanishedBy:opponentEffect 動く（対話あり中断→再開含む） ===")
{
    const s = game("f2-ok", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    putNexus(s, "p1", TSUMETO, 1)
    const victim = putSpirit(s, "p1", VANILLA, 1)
    const oppAtk = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [KOUJU]
    s.players.p2.hand = [POISON_SHOOT]
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2がアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1がフラッシュパス")
    const castErr = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr === null, `p2がポイズンシュート使用 (err:${castErr})`)
    assert(s.pendingChoice !== null, "ポイズンシュートの対象選択が出る")
    const pickErr = handleAction(s, "p2", { type: "resolveChoice", instanceId: victim.instanceId })
    assert(pickErr === null, `victimを選択して消滅させる (err:${pickErr})`)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", `獣王の爪痕谷の選択待ちがp1に出る (kind:${s.pendingChoice?.kind})`)
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (pc.options ?? [])[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, `選択応答(${opt})`)
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: (pc.cardIndices ?? [])[0]! }) === null, "手札の皇獣を選択")
        } else {
            break
        }
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KOUJU), "手札の皇獣が無償召喚された")
}

console.log("=== 4. F2: SD33-011 動かない（破壊／自分のコスト支払い消滅／自分のターン） ===")
{
    const s1 = game("f2-ng-destroy")
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    putNexus(s1, "p1", TSUMETO, 1)
    putSpirit(s1, "p1", VANILLA, 1)
    const oppAtk1 = putSpirit(s1, "p2", VANILLA, 2)
    s1.players.p1.hand = [KOUJU]
    s1.players.p2.hand = [EMPEROR_FLAME]
    assert(handleAction(s1, "p2", { type: "attack", instanceId: oppAtk1.instanceId }) === null, "p2アタック")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2がエンペラーフレイムで破壊")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === KOUJU), "破壊では獣王の爪痕谷は発火しない")

    const s2 = game("f2-ng-selfpay")
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    putNexus(s2, "p1", TSUMETO, 1)
    const mySp = putSpirit(s2, "p1", VANILLA, 1)
    const oppAtk2 = putSpirit(s2, "p2", VANILLA, 2)
    s2.players.p1.hand = [KOUJU, EMPEROR_FLAME]
    assert(handleAction(s2, "p2", { type: "attack", instanceId: oppAtk2.instanceId }) === null, "p2アタック")
    const selfPayErr = handleAction(s2, "p1", {
        type: "castMagic",
        handIndex: 1,
        timing: "flash",
        paySources: [{ instanceId: mySp.instanceId, count: 1 }],
    })
    assert(selfPayErr === null, `p1が自分のスピリットから支払って消滅 (err:${selfPayErr})`)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === KOUJU), "自分のコスト支払い消滅では発火しない")

    const s3 = game("f2-ng-ownturn")
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    putNexus(s3, "p1", TSUMETO, 1)
    const myAtk = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [KOUJU]
    s3.players.p2.hand = [POISON_SHOOT]
    assert(handleAction(s3, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "p1アタック")
    assert(handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2がポイズンシュートで消滅")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === KOUJU), "自分のターンでは発火しない")
}

console.log("=== 5. N1: SD33-X01 【走破】動く（封印中・指定アタック→ブロック→終了時シンボル数ぶんライフ減） ===")
{
    const s = game("n1-ok")
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.soulCore = { zone: "life" }
    const exe = putSpirit(s, "p1", EXECEED, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: exe.instanceId }) === null, "エグゼシードでアタック")
    assert(s.battle?.blockerInstanceId === oppSp.instanceId, "指定アタックで疲労状態の相手が強制ブロック")
    passBoth(s)
    assert(s.battle === null, "バトル終了")
    assert(s.players.p2.life === 3, `シンボル2ぶん相手ライフが5→3に減る (実際:${s.players.p2.life})`)
}

console.log("=== 6. N1: Q16803 ブロック後フラッシュでブロッカーが破壊されても減らせる ===")
{
    const s = game("n1-q16803")
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.soulCore = { zone: "life" }
    const exe = putSpirit(s, "p1", EXECEED, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [EMPEROR_FLAME]
    assert(handleAction(s, "p1", { type: "attack", instanceId: exe.instanceId }) === null, "指定アタック")
    assert(s.battle?.blockerInstanceId === oppSp.instanceId, "ブロック成立")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p1がブロッカーを破壊")
    passBoth(s)
    assert(s.battle === null, "バトル終了")
    assert(s.players.p2.life === 3, `ブロッカー破壊後でもシンボル2ぶん減る (実際:${s.players.p2.life})`)
}

console.log("=== 7. N1: Q16805 エグゼシード2体で【走破】2つ持つ（2体生存→2回／1体破壊→1回） ===")
{
    const s1 = game("n1-q16805-both")
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    s1.players.p1.soulCore = { zone: "life" }
    putSpirit(s1, "p1", EXECEED, 1)
    putSpirit(s1, "p1", EXECEED, 1)
    const atk = putSpirit(s1, "p1", JUKKAN, 1)
    const oppSp = putSpirit(s1, "p2", VANILLA, 1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "十冠でアタック")
    assert(s1.battle?.blockerInstanceId === oppSp.instanceId, "指定アタックでブロック成立")
    passBoth(s1)
    assert(s1.players.p2.life === 3, `エグゼシード2体で【走破】2回→ライフ5→3 (実際:${s1.players.p2.life})`)

    const s2 = game("n1-q16805-one-left")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    s2.players.p1.soulCore = { zone: "life" }
    const exe1 = putSpirit(s2, "p1", EXECEED, 1)
    putSpirit(s2, "p1", EXECEED, 1)
    const atk2 = putSpirit(s2, "p1", JUKKAN, 2)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [POISON_SHOOT]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "十冠でアタック")
    s2.interactiveTargets = true
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2がポイズンシュート")
    assert(handleAction(s2, "p2", { type: "resolveChoice", instanceId: exe1.instanceId }) === null, "exe1を消滅させる")
    s2.interactiveTargets = false
    passBoth(s2)
    assert(s2.players.p2.life === 4, `1体消滅・1体生存→ライフ5→4 (実際:${s2.players.p2.life})`)
}

console.log("=== 8. N1: Q16801 バトル終了前に付与元が場を離れる／封印解除されると減らせない ===")
{
    const s1 = game("n1-q16801-leave")
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    s1.players.p1.soulCore = { zone: "life" }
    const exe = putSpirit(s1, "p1", EXECEED, 1)
    const atk = putSpirit(s1, "p1", JUKKAN, 2)
    putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p2.hand = [POISON_SHOOT]
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "十冠でアタック")
    s1.interactiveTargets = true
    assert(handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2がポイズンシュート")
    assert(handleAction(s1, "p2", { type: "resolveChoice", instanceId: exe.instanceId }) === null, "付与元エグゼシードを消滅")
    s1.interactiveTargets = false
    passBoth(s1)
    assert(s1.players.p2.life === 5, `付与元消滅で【走破】不発→ライフ5のまま (実際:${s1.players.p2.life})`)

    const s2 = game("n1-q16801-unseal")
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    s2.players.p1.soulCore = { zone: "life" }
    const exe2 = putSpirit(s2, "p1", EXECEED, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: exe2.instanceId }) === null, "エグゼシードでアタック")
    assert(s2.battle?.blockerInstanceId !== null, "ブロック成立")
    s2.players.p1.soulCore = { zone: "reserve" }
    passBoth(s2)
    assert(s2.players.p2.life === 5, `封印解除で【走破】不発→ライフ5のまま (実際:${s2.players.p2.life})`)
}

console.log("=== 9. N1: Q16802 ブロックされなかった場合／Q16804 指定しなかった場合（対話あり） ===")
{
    const s1 = game("n1-q16804", true)
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    s1.players.p1.soulCore = { zone: "life" }
    const exe = putSpirit(s1, "p1", EXECEED, 1)
    const oppSp = putSpirit(s1, "p2", VANILLA, 1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: exe.instanceId }) === null, "エグゼシードでアタック")
    assert(s1.pendingChoice?.kind === "target", "指定アタックの対象選択が出る")
    assert(handleAction(s1, "p1", { type: "resolveChoice" }) === null, "指定アタックをスキップ")
    assert(s1.battle?.directedTargetInstanceId === undefined, "指定先なし")
    passBoth(s1)
    assert(handleAction(s1, "p2", { type: "block", instanceId: oppSp.instanceId }) === null, "相手が通常ブロック")
    passBoth(s1)
    assert(s1.battle === null, "バトル終了")
    assert(s1.players.p2.life === 5, `指定しなかったらブロックされてもライフは減らない (実際:${s1.players.p2.life})`)

    const s2 = game("n1-q16802", true)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    s2.players.p1.soulCore = { zone: "life" }
    const exe2 = putSpirit(s2, "p1", EXECEED, 3)
    const oppSp2 = putSpirit(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: exe2.instanceId }) === null, "Lv2エグゼシードでアタック")
    for (let i = 0; i < 8 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.kind === "option") {
            const opt = (pc.options ?? [])[0]!
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", option: opt }) === null, `選択応答(${opt})`)
        } else if (pc.kind === "target") {
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: oppSp2.instanceId }) === null, "oppSp2を選択")
        } else {
            break
        }
    }
    assert(s2.players.p2.field.spirits.length === 0, "指定先がアタック時効果で破壊された")
    assert(s2.battle?.blockerInstanceId === null, "ブロック成立せず通常アタックに戻る")
    passBoth(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s2.battle === null, "バトル終了")
    assert(s2.players.p2.life === 3, `アタックの2点だけ減り【走破】の追加減少は起きない (実際:${s2.players.p2.life})`)
}

console.log("=== 獣王の爪痕谷：ドローステップの枚数+1（SD33-011-1） ===")
{
    const s = game("sd33-011-draw")
    assert(drawStepBonusFor(s, "p1") === 0, "爪痕谷が無ければ加算なし")
    putNexus(s, "p1", TSUMETO, 0)
    refreshLevelAsOverrides(s)
    assert(drawStepBonusFor(s, "p1") === 1, `爪痕谷があればドローステップの枚数+1（実測: ${drawStepBonusFor(s, "p1")}）`)
}

console.log("✅ part1701 全テスト通過")
