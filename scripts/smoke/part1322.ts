// smoke パート1322（BS16-065・BS17-X03・BS19-033：「〜できない」を誘発付与から継続効果 globalConstraint へ移した検証）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const CHIGIRI = "BS16-065" // 誓いの桃園（緑・ネクサス・コスト3・Lv2コア2）
const SEIRYUBI = "BS16-X03" // 烈の覇王セイリュービ（緑・スピリット・コスト7）
const SONKEN = "BS17-X03" // 大牙帝ビャクガロード・ソンケン（緑・スピリット・コスト7）
const GABU = "BS06-028" // ガブノハシ（緑・スピリット・コスト3・【暴風：1】）
const MURASAME = "BS19-033" // 十剣聖ムラサメ（緑・スピリット・コスト7・剣使/爪鳥）
const KAMOME = "BS10-024" // カモメーヴェ（緑・スピリット・コスト3・爪鳥）
const BEETLE = "BS10-068" // ビーム・ビートル（緑・ブレイヴ・コスト4・合体条件コスト4以上）
const BURST = "BS14-030" // グラント・ベンケイ（緑・スピリット・コスト5・ライフ減少後バースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CHIGIRI).name === "誓いの桃園" && getCard(CHIGIRI).type === "nexus", "CHIGIRIは誓いの桃園")
    assert(getCard(SEIRYUBI).name === "烈の覇王セイリュービ" && getCard(SEIRYUBI).type === "spirit", "SEIRYUBIは烈の覇王セイリュービ")
    assert(getCard(SONKEN).name === "大牙帝ビャクガロード・ソンケン" && getCard(SONKEN).type === "spirit", "SONKENは大牙帝ビャクガロード・ソンケン")
    assert(getCard(GABU).name === "ガブノハシ" && getCard(GABU).type === "spirit", "GABUはガブノハシ")
    assert(getCard(MURASAME).name === "十剣聖ムラサメ" && getCard(MURASAME).type === "spirit", "MURASAMEは十剣聖ムラサメ")
    assert(getCard(KAMOME).name === "カモメーヴェ" && getCard(KAMOME).family.includes("爪鳥"), "KAMOMEは爪鳥スピリット")
    assert(getCard(BEETLE).name === "ビーム・ビートル" && getCard(BEETLE).type === "brave", "BEETLEはブレイヴ")
    assert(getCard(BURST).name === "グラント・ベンケイ" && getCard(BURST).effects.some((e) => e.kind === "burst"), "BURSTはバースト持ち")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [VANILLA]
    placeBurst(s, "p2", BURST)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attackAndTakeLife(s: GameState, attackerId: string): void {
    if (s.phase !== "attack") {
        const err = handleAction(s, "p1", { type: "nextPhase" })
        assert(err === null, `アタックステップへ移れる（実際: ${err}）`)
    }
    const errAtk = handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    assert(errAtk === null, `アタック宣言が通る（実際: ${errAtk}）`)
    assert(
        !s.timedEffects.some((t) => t.content.some((c) => c.type === "battleLock")),
        "誘発の battleLock ではなく継続効果で効くため timedEffects に積まれない",
    )
    while (s.isFlashTiming) {
        const errPass = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(errPass === null, `フラッシュパスが通る（実際: ${errPass}）`)
    }
    const errLife = handleAction(s, "p2", { type: "takeLife" })
    assert(errLife === null, `ライフで受けるが通る（実際: ${errLife}）`)
}

console.log("=== 1. BS16-065 誓いの桃園 Lv2：対象スピリット（烈の覇王セイリュービ）のバトル中は相手バースト不可 ===")
{
    const s = game("chigiri-hit")
    putNexus(s, "p1", CHIGIRI, 2)
    const seiryubi = putSpirit(s, "p1", SEIRYUBI, 1)
    attackAndTakeLife(s, seiryubi.instanceId)
    assert(s.pendingChoice === null, "誓いの桃園Lv2により相手のバースト発動確認は立たない")
    assert(s.players.p2.burstSet === true, "相手のバーストはセットされたまま残る")
}

console.log("=== 2. BS16-065 誓いの桃園 Lv2：対象外スピリット（ロクケラトプス）のバトルでは相手バースト可能 ===")
{
    const s = game("chigiri-miss")
    putNexus(s, "p1", CHIGIRI, 2)
    const vanilla = putSpirit(s, "p1", VANILLA, 1)
    attackAndTakeLife(s, vanilla.instanceId)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "対象外のバトルでは相手のバースト発動確認が立つ")
}

console.log("=== 3. BS17-X03 ビャクガロード・ソンケン Lv1：【暴風】持ちのアタック中は相手バースト不可 ===")
{
    const s = game("sonken-hit")
    putSpirit(s, "p1", SONKEN, 1)
    const gabu = putSpirit(s, "p1", GABU, 1)
    attackAndTakeLife(s, gabu.instanceId)
    assert(s.pendingChoice === null, "ソンケンにより【暴風】持ちのアタック中は相手のバースト発動確認は立たない")
    assert(s.players.p2.burstSet === true, "相手のバーストはセットされたまま残る")
}

console.log("=== 4. BS17-X03 ビャクガロード・ソンケン Lv1：非【暴風】スピリットのアタックでは相手バースト可能 ===")
{
    const s = game("sonken-miss")
    putSpirit(s, "p1", SONKEN, 1)
    const vanilla = putSpirit(s, "p1", VANILLA, 1)
    attackAndTakeLife(s, vanilla.instanceId)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "非【暴風】のアタックでは相手のバースト発動確認が立つ")
}

console.log("=== 5. BS19-033 十剣聖ムラサメ【合体時】：爪鳥スピリットのバトル中は相手バースト不可 ===")
{
    const s = game("murasame-hit")
    const murasame = putSpirit(s, "p1", MURASAME, 1)
    const beetle = putSpirit(s, "p1", BEETLE, 1)
    const kamome = putSpirit(s, "p1", KAMOME, 1)
    const errComb = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: beetle.instanceId, hostInstanceId: murasame.instanceId })
    assert(errComb === null, `ムラサメに合体できる（実際: ${errComb}）`)
    attackAndTakeLife(s, kamome.instanceId)
    assert(s.pendingChoice === null, "合体中のムラサメにより爪鳥のバトル中は相手のバースト発動確認は立たない")
    assert(s.players.p2.burstSet === true, "相手のバーストはセットされたまま残る")
}

console.log("=== 6. BS19-033 十剣聖ムラサメ【合体時】：対象外スピリット（非爪鳥）のバトルでは相手バースト可能 ===")
{
    const s = game("murasame-miss")
    const murasame = putSpirit(s, "p1", MURASAME, 1)
    const beetle = putSpirit(s, "p1", BEETLE, 1)
    const vanilla = putSpirit(s, "p1", VANILLA, 1)
    const errComb = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: beetle.instanceId, hostInstanceId: murasame.instanceId })
    assert(errComb === null, `ムラサメに合体できる（実際: ${errComb}）`)
    attackAndTakeLife(s, vanilla.instanceId)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "非爪鳥のバトルでは相手のバースト発動確認が立つ")
}

console.log("=== 7. BS19-033 十剣聖ムラサメ：合体していないときは爪鳥のバトルでも効かない ===")
{
    const s = game("murasame-uncombined")
    putSpirit(s, "p1", MURASAME, 1)
    const kamome = putSpirit(s, "p1", KAMOME, 1)
    attackAndTakeLife(s, kamome.instanceId)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "ムラサメが合体していないときは相手のバースト発動確認が立つ")
}

console.log("すべてのチェックに合格しました 🎉（part1322）")
