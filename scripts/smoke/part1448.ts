// smoke パート1448（BS19-009 流星の剣使いダマスクス：matchesTarget の "selfBp" 解決）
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
import { matchesTarget } from "../../shared/rules/targetFilter"

const DAMASCUS = "BS19-009" // 流星の剣使いダマスクス（赤・Lv2 BP6000・【強化】）
const CAMEL = "BS15-058" // ダブル・キャメル（白ブレイヴ・合体時 BP+3000）
const DUALDO = "BS10-007" // デュアルド（赤・バニラ・Lv2 BP8000）
const VALPERCHER = "BS01-073" // 極彩鳥ヴァルペルチャー（緑・Lv1 BP7000 / Lv2 BP10000）
const ANTMAN = "BS05-024" // 用心棒アントマン（緑・バニラ・Lv1 BP5000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DAMASCUS).name === "流星の剣使いダマスクス" && getCard(DAMASCUS).type === "spirit", "DAMASCUSは流星の剣使いダマスクス")
    assert(getCard(CAMEL).name === "ダブル・キャメル" && getCard(CAMEL).type === "brave", "CAMELはダブル・キャメル")
    assert(getCard(DUALDO).name === "デュアルド" && getCard(DUALDO).type === "spirit", "DUALDOはデュアルド")
    assert(getCard(VALPERCHER).name === "極彩鳥ヴァルペルチャー" && getCard(VALPERCHER).type === "spirit", "VALPERCHERは極彩鳥ヴァルペルチャー")
    assert(getCard(ANTMAN).name === "用心棒アントマン" && getCard(ANTMAN).type === "spirit", "ANTMANは用心棒アントマン")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    s.turnPlayer = "p1"
    s.interactiveTargets = false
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.isFlashTiming && s.pendingChoice === null && !s.winner; i++) {
        if (handleAction(s, "p1", { type: "pass" }) !== null && handleAction(s, "p2", { type: "pass" }) !== null) break
    }
}

console.log("=== 1. 成立する場面：ダマスクス合体BP9000以下（BP8000）にブロックされてアントマンを破壊 ===")
{
    const s = game("bs19-009-hit")
    const dam = put(s, "p1", DAMASCUS, 3) // Lv2 BP6000
    const camel = put(s, "p1", CAMEL, 1) // 合体でBP+3000 → BP9000
    const blocker = put(s, "p2", DUALDO, 3) // Lv2 BP8000 <= 9000（【強化】込みBP7000破壊の対象外）
    const ant = put(s, "p2", ANTMAN, 1) // BP5000 <= 7000（破壊対象）

    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: camel.instanceId, hostInstanceId: dam.instanceId }) === null, "合体が通る")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(handleAction(s, "p1", { type: "attack", instanceId: dam.instanceId }) === null, "アタック宣言が通る")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言が通る")
    passFlash(s)

    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === ant.instanceId), "BP9000以下のブロッカーなのでアントマンが破壊される")
    assert(s.players.p2.trashCards.includes(ANTMAN), "アントマンが相手のトラッシュにある")
}

console.log("=== 2. 成立しない場面：ダマスクス合体BP9000より高い（BP10000）にブロックされても破壊しない ===")
{
    const s = game("bs19-009-miss")
    const dam = put(s, "p1", DAMASCUS, 3) // Lv2 BP6000
    const camel = put(s, "p1", CAMEL, 1) // 合体でBP+3000 → BP9000
    const blocker = put(s, "p2", VALPERCHER, 5) // Lv2 BP10000 > 9000
    const ant = put(s, "p2", ANTMAN, 1) // BP5000 <= 7000

    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: camel.instanceId, hostInstanceId: dam.instanceId }) === null, "合体が通る")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(handleAction(s, "p1", { type: "attack", instanceId: dam.instanceId }) === null, "アタック宣言が通る")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言が通る")
    passFlash(s)

    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === ant.instanceId), "BP10000のブロッカーなので効果は発揮せずアントマンが残る")
    assert(!s.players.p2.trashCards.includes(ANTMAN), "アントマンはトラッシュに送られていない")
}

console.log("=== 3. matchesTarget 単体確認：maxBp / minBp / exactBp の selfBp 解決と selfInstanceId なし ===")
{
    const s = game("selfbp-direct")
    const self = put(s, "p1", VALPERCHER, 1) // BP7000
    const low = put(s, "p2", ANTMAN, 1) // BP5000
    const eq = put(s, "p2", VALPERCHER, 1) // BP7000
    const high = put(s, "p2", VALPERCHER, 5) // BP10000

    assert(matchesTarget(s, "p2", low, { maxBp: "selfBp" }, self.instanceId) === true, "maxBp:selfBp は BP5000<=7000 で一致")
    assert(matchesTarget(s, "p2", eq, { maxBp: "selfBp" }, self.instanceId) === true, "maxBp:selfBp は BP7000<=7000 で一致")
    assert(matchesTarget(s, "p2", high, { maxBp: "selfBp" }, self.instanceId) === false, "maxBp:selfBp は BP10000>7000 で不一致")

    assert(matchesTarget(s, "p2", low, { minBp: "selfBp" }, self.instanceId) === false, "minBp:selfBp は BP5000<7000 で不一致")
    assert(matchesTarget(s, "p2", eq, { minBp: "selfBp" }, self.instanceId) === true, "minBp:selfBp は BP7000>=7000 で一致")
    assert(matchesTarget(s, "p2", high, { minBp: "selfBp" }, self.instanceId) === true, "minBp:selfBp は BP10000>=7000 で一致")

    assert(matchesTarget(s, "p2", low, { exactBp: "selfBp" }, self.instanceId) === false, "exactBp:selfBp は BP5000!=7000 で不一致")
    assert(matchesTarget(s, "p2", eq, { exactBp: "selfBp" }, self.instanceId) === true, "exactBp:selfBp は BP7000===7000 で一致")
    assert(matchesTarget(s, "p2", high, { exactBp: "selfBp" }, self.instanceId) === false, "exactBp:selfBp は BP10000!=7000 で不一致")

    assert(matchesTarget(s, "p2", low, { maxBp: "selfBp" }) === false, "selfInstanceId なしでは maxBp:selfBp は不一致")
    assert(matchesTarget(s, "p2", high, { minBp: "selfBp" }) === false, "selfInstanceId なしでは minBp:selfBp は不一致")
    assert(matchesTarget(s, "p2", eq, { exactBp: "selfBp" }) === false, "selfInstanceId なしでは exactBp:selfBp は不一致")
}

console.log("すべてのチェックに合格しました 🎉（part1448）")
