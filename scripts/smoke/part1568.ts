// smoke パート1568（#1523 PR5：levelAs の sourceMinLevel 指定＋condition selfHasSoulCore で
// 軸が判定されること。現行データにこの組み合わせは0枚のため、既存カードのエントリに
// sourceMinLevel を足して場面を作る（このプロセス内だけ。最後に元へ戻す））
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SIEGFRIED = "BSC22-X01" // 龍皇ジークフリード（赤・スピリット・コスト6。levelAs treatAs:"max"＋condition selfHasSoulCore）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
const entry = getCard(SIEGFRIED).effects.find((e) => e.kind === "levelAs")
{
    assert(getCard(SIEGFRIED).name === "龍皇ジークフリード" && getCard(SIEGFRIED).type === "spirit", "SIEGFRIEDは龍皇ジークフリード")
    assert(entry !== undefined && entry.kind === "levelAs" && entry.treatAs === "max", "levelAs treatAs:max のエントリがある")
    assert(entry !== undefined && entry.kind === "levelAs" && entry.condition !== undefined && "selfHasSoulCore" in entry.condition, "condition は selfHasSoulCore")
    assert(entry !== undefined && entry.kind === "levelAs" && entry.sourceMinLevel === undefined && entry.sourceLevels === undefined, "現行データに sourceMinLevel／sourceLevels は無い（0枚）")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

if (entry !== undefined && entry.kind === "levelAs") {
    // sourceMinLevel 指定時は entryActive を通らない経路になる
    entry.sourceMinLevel = 1
    try {
        console.log("=== 1. ソウルコアが無い：sourceMinLevel 指定でも selfHasSoulCore が判定され、最大Lv扱いにならない ===")
        {
            const s = game("1568-nosoul")
            const me = put(s, "p1", SIEGFRIED, 1)
            assert(currentLevel(me).level === 1, "ソウルコア無しでは素のLv1のまま")
        }
        console.log("=== 2. ソウルコアがある：最大Lv扱いになる ===")
        {
            const s = game("1568-soul")
            const me = put(s, "p1", SIEGFRIED, 1)
            me.soulCoreOn = true
            s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
            refreshLevelAsOverrides(s)
            assert(currentLevel(me).level === getCard(SIEGFRIED).levels.length, "ソウルコア有りでは最大Lvとして扱われる")
        }
    } finally {
        delete entry.sourceMinLevel
    }
}

console.log("すべてのチェックに合格しました 🎉（part1568）")
