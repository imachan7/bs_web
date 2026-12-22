// smoke パート1438（#1274：付与されたが発揮しない問題の修正と、
// キーワード付与の形の validate 検査。形A＝エンジン側保持判定／形B＝ペア付与／
// 禁止形＝ラベルだけ付与して効かない、を KEYWORD_GRANT_FORMS で落とす）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    destroyTargetsBatch,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { validateCards } from "../validate-cards"

const BAI = "BS21-X02" // 双頭の龍王バイ・ジャオウ（妖蛇すべてにを与える）
const QUEEN = "BS24-X02" // 冥府三巨頭クイン・メドゥーク（素＋持ちにを与える）
const CYCLO = "BS04-015" // サイクロ・ワインダー（妖蛇・素のなし）
const BARAM = "SD01-011" // 冥闘士バラム（素の持ち）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BAI).name === "双頭の龍王バイ・ジャオウ", "BAIはバイ・ジャオウ")
    assert(getCard(QUEEN).name === "冥府三巨頭クイン・メドゥーク", "QUEENはクイン・メドゥーク")
    assert((getCard(CYCLO).family ?? []).includes("妖蛇"), "CYCLOは系統：妖蛇")
    assert(
        getCard(BARAM).effects.some((e) => e.kind === "keyword" && e.keyword === "jugeki"),
        "BARAMは素の持ち",
    )
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2" // クインの付与は『相手のターン』
    s.phase = "main"
    s.interactiveTargets = interactive
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

const alive = (s: GameState, pid: PlayerId, id: string): boolean =>
    s.players[pid].field.spirits.some((x) => x.instanceId === id)

console.log("=== 1. 付与の連鎖（バイ・ジャオウ→、クイン→）で発揮する ===")
{
    const s = game("grant-chain")
    put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const cyclo = put(s, "p1", CYCLO, 1)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    destroySpirit(s, "p1", cyclo.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(alive(s, "p1", cyclo.instanceId), "付与されたで回復状態で場に残る")
    assert(!cyclo.isRested, "回復状態で残る")
    assert(s.players.p2.life === lifeBefore - 1, "コストとして相手ライフが1減る")
    assert(s.players.p2.trashCores === trashBefore + 1, "コストのコアは相手トラッシュへ")
}

console.log("=== 2. 素の持ちへの付与でも発揮する（バイ・ジャオウなし） ===")
{
    const s = game("grant-baram")
    put(s, "p1", QUEEN, 1)
    const baram = put(s, "p1", BARAM, 1)
    const lifeBefore = s.players.p2.life
    destroySpirit(s, "p1", baram.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(alive(s, "p1", baram.instanceId), "付与されたで場に残る")
    assert(s.players.p2.life === lifeBefore - 1, "コストとして相手ライフが1減る")
}

console.log("=== 3. 素持ちの従来動作と二重確認なし（クイン自身＋バイ・ジャオウ） ===")
{
    const s = game("native-queen")
    put(s, "p1", BAI, 1) // クイン自身も妖蛇なので→付与を受ける
    const queen = put(s, "p1", QUEEN, 1)
    const lifeBefore = s.players.p2.life
    destroySpirit(s, "p1", queen.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(alive(s, "p1", queen.instanceId), "素持ちで場に残る")
    assert(s.players.p2.life === lifeBefore - 1, "素持ちと付与分で二重に払わない（ライフ-1だけ）")
}

console.log("=== 4. クインLv2のボイド置きが付与分のコストにも効く（Q4730） ===")
{
    const s = game("grant-void")
    put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 3) // Lv2
    const cyclo = put(s, "p1", CYCLO, 1)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    destroySpirit(s, "p1", cyclo.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(alive(s, "p1", cyclo.instanceId), "付与されたで場に残る")
    assert(s.players.p2.life === lifeBefore - 1, "コストとして相手ライフが1減る")
    assert(s.players.p2.trashCores === trashBefore, "コストのコアはトラッシュでなくボイドへ")
}

console.log("=== 5. 同時破壊でも1体ずつ発揮する ===")
{
    const s = game("grant-simultaneous")
    put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const cyclo = put(s, "p1", CYCLO, 1)
    const baram = put(s, "p1", BARAM, 1)
    const lifeBefore = s.players.p2.life
    destroyTargetsBatch(
        s,
        "p2",
        [
            { pid: "p1", instanceId: cyclo.instanceId },
            { pid: "p1", instanceId: baram.instanceId },
        ],
        { sourcePid: "p2", sourceType: "spirit" },
    )
    assert(alive(s, "p1", cyclo.instanceId) && alive(s, "p1", baram.instanceId), "同時破壊でも2体とも場に残る")
    assert(s.players.p2.life === lifeBefore - 2, "コストは1体ずつ払う（ライフ-2）")
}

console.log("=== 6. 動かない側: 自分のターン（付与は『相手のターン』）／自分の効果で破壊 ===")
{
    const s = game("grant-own-turn")
    s.turnPlayer = "p1"
    put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const cyclo = put(s, "p1", CYCLO, 1)
    const lifeBefore = s.players.p2.life
    destroySpirit(s, "p1", cyclo.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!alive(s, "p1", cyclo.instanceId), "自分のターンはが付与されず破壊される")
    assert(s.players.p2.life === lifeBefore, "ライフは減らない")
}
{
    const s = game("grant-own-effect")
    put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const cyclo = put(s, "p1", CYCLO, 1)
    const lifeBefore = s.players.p2.life
    destroySpirit(s, "p1", cyclo.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!alive(s, "p1", cyclo.instanceId), "自分の効果による破壊では発揮しない（相手による破壊時）")
    assert(s.players.p2.life === lifeBefore, "ライフは減らない")
}

console.log("=== 7. 対話モードでは確認が出て、答えると確定する ===")
{
    const s = game("grant-interactive", true)
    put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const cyclo = put(s, "p1", CYCLO, 1)
    const lifeBefore = s.players.p2.life
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: cyclo.instanceId }], {
        sourcePid: "p2",
        sourceType: "spirit",
    })
    assert(s.pendingChoice?.reviveConfirm !== undefined, "付与分でも復活確認が立つ")
    assert(alive(s, "p1", cyclo.instanceId), "確認中は場に残っている")
    assert(s.players.p2.life === lifeBefore, "確認中はコスト未払い")
    assert(act(s, "p1", { type: "resolveChoice", option: "復活させる" }) === null, "「復活させる」を選ぶ")
    assert(s.pendingChoice === null, "選択待ちが解消される")
    assert(alive(s, "p1", cyclo.instanceId), "場に残る")
    assert(s.players.p2.life === lifeBefore - 1, "コストとして相手ライフが1減る")
}

console.log("=== 8. validate: 付与の形の検査 ===")
{
    type Obj = Record<string, unknown>
    const issuesOf = (cardId: string, mutate: (effects: Obj[]) => void): string[] => {
        const card = structuredClone(getCard(cardId))
        mutate(card.effects as unknown as Obj[])
        return validateCards([card]).map((i) => i.message)
    }
    // 実データは通る（形A単独・形Bペア・期間付与の既存形）
    for (const id of [QUEEN, "BS11-070", "BS12-068", "BS25-072", "SD24-011"]) {
        assert(validateCards([getCard(id)]).length === 0, `${id} の実データは検査を通る`)
    }
    // paired のペアを外すと落ちる（聖命付与 BS11-070 の effectGrant を除去）
    const noPair = issuesOf("BS11-070", (effects) => {
        const at = effects.findIndex((e) => e.kind === "effectGrant")
        effects.splice(at, 1)
    })
    assert(noPair.some((m) => m.includes("seimei") && m.includes("paired")), `ペア無しの聖命付与を落とす（実際: ${noPair.join(" / ")}）`)
    // labelOnly の付与は落ちる（バニラに付与を足す）
    const labelOnly = issuesOf(VANILLA, (effects) => {
        effects.push({ id: "TEST-e1", kind: "keywordGrant", levels: null, keyword: "rensa", target: "ownAll" })
    })
    assert(labelOnly.some((m) => m.includes("rensa") && m.includes("labelOnly")), `参照専用キーワードの付与を落とす（実際: ${labelOnly.join(" / ")}）`)
    // 期間付与の真・激突は opponentMustBlock のペアを外すと落ちる（BS25-072）
    const noShinPair = issuesOf("BS25-072", (effects) => {
        const walk = (node: unknown): void => {
            if (Array.isArray(node)) {
                node.forEach(walk)
                return
            }
            if (node === null || typeof node !== "object") return
            const obj = node as Obj
            if (obj.type === "opponentMustBlock") delete obj.shinGekitotsu
            Object.values(obj).forEach(walk)
        }
        walk(effects)
    })
    assert(noShinPair.some((m) => m.includes("shinGekitotsu")), `ペア無しの期間付与を落とす（実際: ${noShinPair.join(" / ")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1438）")
