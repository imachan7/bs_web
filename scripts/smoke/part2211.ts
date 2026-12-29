// smoke パート2211（#2445：終ノ型 BS35-XX02 の【六天連鎖：シンボル6色】が場の並び順で
// 発揮しない。colorAs の付与前に symbolFix の条件判定をしていた順序依存の回帰テスト）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolColors } from "../../shared/rules"

const ICHIBAN = "SD32-002" // イチバンスピアー（白・スピリット）
const SHU = "BS35-XX02" // 天魔王ゴッド・ゼクス -終ノ型-（白シンボル・Lv3で6色固定）
const GO = "BS35-041" // 天魔王ゴッド・ゼクス -伍ノ型-（白・緑/黄としても扱う）
const HONMARU = "BS33-061" // 大龍城・本丸（赤シンボル2つ・ネクサス）
const OWARI = "BS34-071" // オワリノセカイ（緑・青シンボル・ネクサス）
const PALACE = "BS35-075" // No.4 パレスキャッスル（紫シンボル・ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ICHIBAN).name === "イチバンスピアー" && getCard(ICHIBAN).type === "spirit", "SD32-002はイチバンスピアー")
    assert(getCard(SHU).name === "天魔王ゴッド・ゼクス -終ノ型-" && getCard(SHU).symbol.join(",") === "white", "BS35-XX02は終ノ型・白シンボル")
    assert(getCard(GO).name === "天魔王ゴッド・ゼクス -伍ノ型-" && getCard(GO).type === "spirit", "BS35-041は伍ノ型")
    assert(getCard(HONMARU).name === "大龍城・本丸" && getCard(HONMARU).type === "nexus", "BS33-061は大龍城・本丸")
    assert(getCard(OWARI).name === "オワリノセカイ" && getCard(OWARI).symbol.join(",") === "green,blue", "BS34-071はオワリノセカイ・緑青シンボル")
    assert(getCard(PALACE).name === "No.4 パレスキャッスル" && getCard(PALACE).symbol.join(",") === "purple", "BS35-075は紫シンボルのネクサス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): void {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
}

// 報告盤面：黄は伍ノ型の「緑/黄としても扱う」だけが供給源で、シンボル色数は6色
function reportBoard(seed: string, goFirst: boolean): { s: GameState; shu: ReturnType<typeof createInstance>; go: ReturnType<typeof createInstance> } {
    const s = game(seed)
    s.players.p2.life = 7
    putSpirit(s, "p1", ICHIBAN, 1)
    let shu: ReturnType<typeof createInstance>
    let go: ReturnType<typeof createInstance>
    if (goFirst) {
        go = putSpirit(s, "p1", GO, 4)
        shu = putSpirit(s, "p1", SHU, 5)
    } else {
        shu = putSpirit(s, "p1", SHU, 5)
        go = putSpirit(s, "p1", GO, 4)
    }
    putNexus(s, "p1", HONMARU, 0)
    putNexus(s, "p1", OWARI, 0)
    putNexus(s, "p1", PALACE, 0)
    refreshLevelAsOverrides(s)
    return { s, shu, go }
}

console.log("=== 1. 報告の並び（終ノ型が伍ノ型より前）でも6色固定される ===")
{
    const { s, shu } = reportBoard("case1", false)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: shu.instanceId })
    assert(
        instanceSymbolColors(shu).join(",") === "red,purple,green,white,yellow,blue",
        `アタック中の終ノ型が6色6シンボルに固定される（実際: ${instanceSymbolColors(shu).join(",")}）`,
    )
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 1, `6シンボルでライフが7→1になる（残${s.players.p2.life}）`)
}

console.log("=== 2. 逆の並び（伍ノ型が前）でも同じ結果 ===")
{
    const { s, shu } = reportBoard("case2", true)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: shu.instanceId })
    assert(
        instanceSymbolColors(shu).join(",") === "red,purple,green,white,yellow,blue",
        `アタック中の終ノ型が6色6シンボルに固定される（実際: ${instanceSymbolColors(shu).join(",")}）`,
    )
}

console.log("=== 3. 黄の供給源（伍ノ型）が離れたら固定は残らない ===")
{
    const { s, shu, go } = reportBoard("case3", false)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: shu.instanceId })
    assert(instanceSymbolColors(shu).length === 6, "前提：アタック中は6シンボルに固定されている")
    // 伍ノ型を場から除いて再計算する（黄が欠けて5色になる）
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== go.instanceId)
    refreshLevelAsOverrides(s)
    assert(
        instanceSymbolColors(shu).join(",") === "white",
        `供給源が離れたら白1つに戻る（実際: ${instanceSymbolColors(shu).join(",")}）`,
    )
}

console.log("=== 4. 同型：黄シンボル追加（symbolAddGrant）が後ろにあっても6色固定される ===")
{
    const TEST_ADD = "TEST-SYMBOLADD-YELLOW-2211"
    CARD_DB.set(TEST_ADD, {
        ...getCard(VANILLA),
        cardId: TEST_ADD,
        name: "テスト用黄シンボル追加スピリット",
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        effects: [
            {
                id: "TEST-2211-e1",
                kind: "symbolAddGrant",
                levels: [1],
                target: "self",
                color: "yellow",
                count: 1,
            },
        ],
    })
    const s = game("case4")
    putSpirit(s, "p1", ICHIBAN, 1)
    const shu = putSpirit(s, "p1", SHU, 5)
    putSpirit(s, "p1", TEST_ADD, 1)
    putNexus(s, "p1", HONMARU, 0)
    putNexus(s, "p1", OWARI, 0)
    putNexus(s, "p1", PALACE, 0)
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: shu.instanceId })
    assert(
        instanceSymbolColors(shu).join(",") === "red,purple,green,white,yellow,blue",
        `黄シンボル追加が供給源でも6色6シンボルに固定される（実際: ${instanceSymbolColors(shu).join(",")}）`,
    )
}
