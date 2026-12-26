// smoke パート1807（Q6267：【連鎖】の開始時点のシンボル数スナップショットを2段以上の全カード共通にする）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules/symbols"

const U046 = "BS39-046" // 壬戌兵ツインヘッドビーグル（青・コスト6・Lv2で緑としても扱う・2段連鎖）
const BURNING = "BS21-073" // バーニングフォース（赤・フラッシュ・[紫]トラッシュのコスト7召喚/[黄]コスト6以上アンブロ）
const TANUGURIN = "BS28-021" // タヌグリン（緑・召喚時コア置き→[赤]ネクサス破壊/[赤][赤]BP4000以下破壊）
const CENTAUR = "BS38-022" // 獄風の魔術師セントール（緑・アタック時疲労→[極]バウンス/[極][極]回復）
const MAGOO = "BS14-011" // 焔竜魔皇マ・グー（赤・Lv1=1コア/Lv2=3コアで古竜すべてに赤シンボル+1）
const YELLOW7 = "BS03-068" // フォルトロス（黄・コスト7・バニラ・黄シンボル1）
const PURPLE_SP = "BS01-030" // グリプ・ハンズ（紫・コスト3）
const GREEN_SP = "BS01-054" // ショックイーター（緑・コスト2）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・極シンボル1）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const RESTED_BIG = "BS24-056" // ガレオン・ゴレム（青・コスト8）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(U046).name === "壬戌兵ツインヘッドビーグル", "U046はツインヘッドビーグル")
    assert(getCard(BURNING).name === "バーニングフォース" && getCard(BURNING).type === "magic", "BURNINGはバーニングフォース")
    assert(getCard(TANUGURIN).name === "タヌグリン" && getCard(TANUGURIN).type === "spirit", "TANUGURINはタヌグリン")
    assert(getCard(CENTAUR).name === "獄風の魔術師セントール" && getCard(CENTAUR).type === "spirit", "CENTAURはセントール")
    assert(getCard(MAGOO).name === "焔竜魔皇マ・グー" && getCard(MAGOO).colors.includes("red"), "MAGOOはマ・グー")
    assert(getCard(YELLOW7).name === "フォルトロス" && getCard(YELLOW7).cost === 7 && getCard(YELLOW7).colors.includes("yellow"), "YELLOW7はコスト7の黄スピリット")
    assert(getCard(PURPLE_SP).name === "グリプ・ハンズ" && getCard(PURPLE_SP).colors.includes("purple"), "PURPLE_SPは紫スピリット")
    assert(getCard(GREEN_SP).name === "ショックイーター" && getCard(GREEN_SP).colors.includes("green"), "GREEN_SPは緑スピリット")
    assert(getCard(RESTED_BIG).name === "ガレオン・ゴレム" && getCard(RESTED_BIG).cost === 8, "RESTED_BIGはコスト8")
    assert(getCard(RED_NEXUS).name === "燃えさかる戦場" && getCard(RED_NEXUS).type === "nexus", "RED_NEXUSはネクサス")
    assert(getCard(ULT4).name === "アルティメット・ドラグサウルス" && getCard(ULT4).type === "ultimate", "ULT4はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS39-046（平らな配列 [destroy, if, if] で rensaSnapshot 無しでも Q6267 が効く） ===")
{
    const s = game("rensa-046-lv1")
    putSpirit(s, "p1", GREEN_SP, 1) // 緑シンボル1
    const beagle = putSpirit(s, "p1", U046, 1) // Lv1 (Lv2は2コア)
    const oppLow = putSpirit(s, "p2", VANILLA, 1, false)
    const oppRested = putSpirit(s, "p2", RESTED_BIG, 1, true)
    fireSummonTrigger(s, "p1", beagle)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "1: コスト5以下を破壊")
    assert(beagle.cores === 2, `1: [緑]でコア+1されLv2になる（実際: ${beagle.cores}）`)
    assert(countSymbols(s.players.p1, ["green"]) === 2, "1: 解決後は緑シンボル2になっている")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "1: 開始時は緑1だったので2段目[緑][緑]は発揮しない")
}
{
    const s = game("rensa-046-lv2")
    putSpirit(s, "p1", GREEN_SP, 1)
    const beagle = putSpirit(s, "p1", U046, 2) // Lv2スタート → 緑シンボル2
    putSpirit(s, "p2", VANILLA, 1, false)
    const oppRested = putSpirit(s, "p2", RESTED_BIG, 1, true)
    fireSummonTrigger(s, "p1", beagle)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "1: 開始時に緑2なら2段目[緑][緑]も発揮してデッキ下へ")
}

console.log("=== 2. 別カード：連鎖の1段目でシンボルが増えても2段目が発揮されない ===")
{
    // 2a: BS21-073（バーニングフォース）：1段目[紫]でトラッシュから黄コスト7を召喚しても、2段目[黄]は発揮されない
    const s = game("rensa-burning-no-yellow")
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", PURPLE_SP, 1) // 紫シンボル1・黄シンボル0
    s.players.p1.hand = [BURNING]
    s.players.p1.trashCards = [YELLOW7]
    s.players.p1.reserve = 15
    const oppBlocker = putSpirit(s, "p2", RESTED_BIG, 1) // コスト8・高BP（e1のBP4000以下破壊に当たらない）
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // p2 フラッシュパス → p1 フラッシュでバーニングフォース使用
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `2a: バーニングフォース使用成功（err=${err}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === YELLOW7), "2a: 1段目[紫]で黄コスト7が召喚された")
    assert(countSymbols(s.players.p1, ["yellow"]) === 1, "2a: 召喚後は黄シンボル1になっている")
    // フラッシュ終了してブロック宣言へ
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blockErr === null, `2a: 開始時は黄0だったので[黄]は発揮せずコスト8でブロックできる（err=${blockErr}）`)
}
{
    // 2b: 対照（開始時から黄シンボル1あり）：[黄]が発揮してコスト8でブロックできない
    const s = game("rensa-burning-with-yellow")
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", PURPLE_SP, 1)
    putSpirit(s, "p1", YELLOW7, 1) // 開始時から黄シンボル1
    s.players.p1.hand = [BURNING]
    s.players.p1.reserve = 15
    const oppBlocker = putSpirit(s, "p2", RESTED_BIG, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blockErr !== null, "2b: 開始時に黄1あれば[黄]が発揮してコスト8ではブロックできない")
}
{
    // 2c: 連鎖の1段目のコア置きで別の自分の個体（マ・グー）がLv2になって赤シンボルが1→2に増えても、2段目[赤][赤]は発揮されない
    const s = game("rensa-other-lvup")
    const magoo = putSpirit(s, "p1", MAGOO, 2) // Lv1 (Lv2は3コア → 赤シンボル1→2)
    const src = putSpirit(s, "p1", GREEN_SP, 1)
    assert(countSymbols(s.players.p1, ["red"]) === 1, "2c: 開始時は赤シンボル1")
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", src, {
        type: "sequence",
        actions: [
            {
                type: "if",
                rensa: true,
                cond: { count: { ownColorSymbols: "red" }, atLeast: 1 },
                then: { type: "placeCores", from: "void", to: "spirit", count: 1, filter: { color: "red" } },
            },
            {
                type: "if",
                rensa: true,
                cond: { count: { ownColorSymbols: "red" }, atLeast: 2 },
                then: { type: "draw", count: 1 },
            },
        ],
    }, undefined)
    assert(magoo.cores === 3, `2c: 1段目のコア置きでマ・グーがLv2になる（cores=${magoo.cores}）`)
    assert(countSymbols(s.players.p1, ["red"]) === 2, "2c: 解決後は赤シンボル2になっている")
    assert(s.players.p1.hand.length === handBefore, "2c: 連鎖1段目で別個体のLvが上がってシンボルが増えても2段目は発揮しない")
}

console.log("=== 3. 前の効果（連鎖の上の文）で増えたシンボルは数える（BS28-021 タヌグリン） ===")
{
    const s = game("rensa-prev-effect-counts")
    const magoo = putSpirit(s, "p1", MAGOO, 2) // Lv1 (赤1)。タヌグリンの上の文で+1コア → Lv2 (赤2)
    const tanugurin = putSpirit(s, "p1", TANUGURIN, 1)
    const oppNexus = putNexus(s, "p2", RED_NEXUS, 0)
    const oppLow = putSpirit(s, "p2", VANILLA, 1) // BP1000 <= 4000
    assert(countSymbols(s.players.p1, ["red"]) === 1, "3: 召喚前は赤シンボル1")
    fireSummonTrigger(s, "p1", tanugurin)
    assert(magoo.cores === 3, `3: 前の効果でマ・グーにコア+1されLv2になる（cores=${magoo.cores}）`)
    assert(countSymbols(s.players.p1, ["red"]) === 2, "3: 連鎖開始時点で赤シンボル2")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNexus.instanceId), "3: [赤]で相手ネクサスを破壊")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "3: 前の効果で増えた赤2を数え、[赤][赤]も発揮して相手スピリットを破壊")
}

console.log("=== 4. 1段目に選択待ち（interactiveTargets: true）が挟まっても控えた数が使われる ===")
{
    const s = game("rensa-interactive-wait", true)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", PURPLE_SP, 1) // 紫1・黄0
    s.players.p1.hand = [BURNING]
    s.players.p1.trashCards = [YELLOW7]
    s.players.p1.reserve = 15
    const oppBlocker = putSpirit(s, "p2", RESTED_BIG, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `4: バーニングフォース使用（err=${err}）`)
    assert(s.pendingChoice !== null, "4: 1段目[紫]のトラッシュ召喚で選択待ちが発生する")
    let steps = 0
    while (s.pendingChoice !== null && steps < 10) {
        steps++
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const val = pc.options?.[0] ?? ""
            const e = handleAction(s, pc.pid, { type: "resolveChoice", option: val })
            assert(e === null, `4: option応答成功（val=${val}, err=${e}）`)
        } else if (pc.kind === "card") {
            const e = handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: 0 })
            assert(e === null, `4: card選択成功（err=${e}）`)
        } else if (pc.kind === "target") {
            const e = handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            assert(e === null, `4: target選択成功（err=${e}）`)
        } else {
            assert(false, `4: 想定外の選択待ち kind=${pc.kind}`)
            break
        }
    }
    assert(s.pendingChoice === null, "4: 選択待ちをすべて解決した")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === YELLOW7), "4: 対話選択で黄コスト7が召喚された")
    assert(countSymbols(s.players.p1, ["yellow"]) === 1, "4: 召喚後は黄シンボル1になっている")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(blockErr === null, `4: 選択待ちから再開しても控えた黄0が使われ、[黄]は発揮せずコスト8でブロックできる（err=${blockErr}）`)
}

console.log("=== 5. BS38-022 の究極シンボル（" + '"ultimate"' + " もスナップショット対象） ===")
{
    // 5a: BS38-022 究極シンボル1つ → [極]バウンスのみ、[極][極]回復は不発
    const s = game("rensa-centaur-ult1")
    const centaur = putSpirit(s, "p1", CENTAUR, 1)
    putUltimate(s, "p1", ULT4, 1) // 極シンボル1
    const oppSp = putSpirit(s, "p2", VANILLA, 1, false)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: centaur.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "5a: [極]で疲労した相手スピリットを手札に戻す")
    assert(centaur.isRested === true, "5a: 極シンボル1つなので[極][極]は不発で疲労のまま")
}
{
    // 5b: BS38-022 究極シンボル2つ → [極]バウンス＋[極][極]回復の両方発揮
    const s = game("rensa-centaur-ult2")
    const centaur = putSpirit(s, "p1", CENTAUR, 1)
    putUltimate(s, "p1", ULT4, 1)
    putUltimate(s, "p1", ULT4, 1) // 極シンボル2
    const oppSp = putSpirit(s, "p2", VANILLA, 1, false)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: centaur.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "5b: [極]で相手スピリットを手札に戻す")
    assert(centaur.isRested === false, "5b: 極シンボル2つなので[極][極]も発揮して回復する")
}
{
    // 5c: 連鎖の1段目で究極シンボルが1→2に増えても、2段目[極][極]は控えた1で判定され不発
    const s = game("rensa-ultimate-snapshot")
    const src = putSpirit(s, "p1", CENTAUR, 1)
    putSpirit(s, "p1", VANILLA, 1) // BS24-058の召喚条件（赤スピリット1体以上）
    putUltimate(s, "p1", ULT4, 1) // 極シンボル1
    s.players.p1.hand = [ULT4]
    const handAfterSummon = 0
    resolveAction(s, "p1", src, {
        type: "sequence",
        actions: [
            {
                type: "if",
                rensa: true,
                cond: { count: { ownColorSymbols: "ultimate" }, atLeast: 1 },
                then: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "ultimate" } },
            },
            {
                type: "if",
                rensa: true,
                cond: { count: { ownColorSymbols: "ultimate" }, atLeast: 2 },
                then: { type: "draw", count: 1 },
            },
        ],
    }, undefined)
    assert(countSymbols(s.players.p1, ["ultimate"]) === 2, "5c: 1段目のアルティメット召喚で極シンボルが2になった")
    assert(s.players.p1.hand.length === handAfterSummon, `5c: 開始時の極シンボル1が控えられているので2段目[極][極]は不発（hand=${s.players.p1.hand.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1807）")
