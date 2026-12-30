// smoke パート2197（BS45-X08 創界神イシス Lv2【神域】：場の天霊がライフを払う実経路で発火する。#2434・Q22887〜Q22890）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ISIS = "BS45-X08" // 創界神イシス（黄・ネクサス）
const FREEZIEL = "BS44-055" // 水の天使フリージエル（天霊）
const MILLEDIEL = "BS44-X05" // 水の熾天使ミレディエル（天霊）
const RAMDIEL = "BS45-051" // 神世界紀行 土の熾天使ラムディエル（天霊・手札フラッシュ）
const ISISTAR = "BS45-X05" // 星天使女神イシスター（天霊・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ISIS).name === "創界神イシス" && getCard(ISIS).type === "nexus", "ISISは創界神イシス")
    assert(getCard(FREEZIEL).family.includes("天霊"), "FREEZIELは天霊")
    assert(getCard(MILLEDIEL).family.includes("天霊"), "MILLEDIELは天霊")
    assert(getCard(RAMDIEL).family.includes("天霊"), "RAMDIELは天霊")
    assert(getCard(ISISTAR).name === "星天使女神イシスター" && getCard(ISISTAR).family.includes("天霊"), "ISISTARは天霊")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = false
    enableSoulCore(s)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field[getCard(cardId).nexusKind === "grandwalker" ? "grandwalkers" : "nexuses"].push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. フリージエルがライフを払って回復すると相手ライフが減る ===")
{
    const s = game("isis-055")
    put(s, "p1", ISIS, 5) // Lv2
    const f = put(s, "p1", FREEZIEL, 1)
    handleAction(s, "p1", { type: "attack", instanceId: f.instanceId })
    assert(s.players.p1.life === 4, "自分のライフが1減る")
    assert(s.players.p2.life === 4, "イシス神域で相手ライフが1減る")
    assert(s.players.p2.reserve === 21, "相手ライフのコアはリザーブへ")
}

console.log("=== 2. ミレディエルがライフのコアを自身に置くと相手ライフが減る ===")
{
    const s = game("isis-x05")
    put(s, "p1", ISIS, 5)
    const m = put(s, "p1", MILLEDIEL, 3) // Lv2
    handleAction(s, "p1", { type: "attack", instanceId: m.instanceId })
    assert(s.players.p2.life === 4, "イシス神域で相手ライフが1減る")
}

console.log("=== 3. ラムディエルの手札フラッシュでは減らない（Q22889） ===")
{
    const s = game("isis-ram")
    put(s, "p1", ISIS, 5)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [RAMDIEL]
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.life === 4, "ライフ1コストで召喚した")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === RAMDIEL), "ラムディエルが召喚されている")
    assert(s.players.p2.life === 5, "手札からの効果ではイシス神域は発火しない")
}

console.log("=== 4. イシスLv1では減らない ===")
{
    const s = game("isis-lv1")
    put(s, "p1", ISIS, 0) // Lv1
    const f = put(s, "p1", FREEZIEL, 1)
    handleAction(s, "p1", { type: "attack", instanceId: f.instanceId })
    assert(s.players.p1.life === 4, "自分のライフが1減る")
    assert(s.players.p2.life === 5, "Lv1では神域が働かない")
}

console.log("=== 5. イシスターがライフのコアを自身に置くと神域でも相手ライフが減る ===")
{
    const s = game("isis-isistar")
    s.interactiveTargets = true
    put(s, "p1", ISIS, 5) // Lv2
    const isi = put(s, "p1", ISISTAR, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: isi.instanceId })
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options!
            const opt = opts.find((o) => o.includes("ライフのコア1個")) ?? opts.find((o) => !/しない|使わない|いいえ/.test(o)) ?? opts[0]!
            handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(s.players.p1.life === 4, "自分のライフが1減る")
    assert(s.players.p2.life === 3, "相手ライフはイシスター自身の効果1＋神域1で計2減る")
    assert(s.players.p2.trashCores === 1, "自身の効果分は相手トラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part2197）")
