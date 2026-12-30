// smoke パート2263（BS50 u01：創界神・神話ブレイヴに触れる10枚。BS50-027はremoveCoresにpierce未対応のため除外。BS50_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"
import { attachBrave as engineAttachBrave } from "../../server/src/logic/brave"

const C003 = "BS50-003" // アバタードラゴン・グリーン（赤・コスト4・古竜/創造）
const C006 = "BS50-006" // 冥界の処刑人カルノ（赤・コスト5・天渡/地竜/竜人）
const C008 = "BS50-008" // 聖仙龍マ・ダクシャ -人態-（赤・コスト6・天渡/古竜）
const C016 = "BS50-016" // シタールドラゴン（紫・コスト3・死竜）
const C017 = "BS50-017" // 魔界従士デスムスカ（紫・コスト3・呪鬼）
const C018 = "BS50-018" // ゴッドシーカー 陰陽式鬼（紫・コスト3・魔影）
const C029 = "BS50-029" // 天空勇士ファラ・フィッシャー（緑・コスト3・爪鳥）
const C034 = "BS50-034" // 武双騎士センチビルド（緑・コスト5・天渡/殻人）
const C039 = "BS50-039" // ゴッドシーカー ヴァーマナ（白・コスト3・甲竜）
const C047 = "BS50-047" // クリシュナーガ・ギャーラエ（白・コスト7・甲竜）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DIRYU_COST7 = "BS02-X05" // 暴双龍ディラノス（赤・コスト7・地竜）
const DIRYU_COST5 = "BS01-017" // ランスラプトル（赤・コスト5・地竜）
const KORYU_OPENER = "BS48-003" // 古竜の召喚時デッキオープン持ち
const NEXUS_NORMAL = "BS01-098" // 燃えさかる戦場（赤・通常ネクサス）
const FIELD_MAGIC = "BS48-RV011" // 舞華ドロー（黄・フィールドに置くマジック）
const GW_ZEUS = "BS46-X09" // 創界神ゼウス（赤・創界神ネクサス・Lv2=6コア）
const GW_BRAHMA = "BS48-X08" // 創造の創界神ブラフマー（赤・創界神ネクサス・【転神】持ち）
const SAGA_GREEN = "BS48-078" // 神刃牙ゴッドファング（緑1色・神話ブレイヴ）
const SAGA_RED = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤1色・神話ブレイヴ）
const BRAVE_GREEN_NORMAL = "BS10-067" // からくり犬シバ（緑・通常ブレイヴ）
const MAKAI_COST8 = "BS01-X02" // 魔界七将デスペラード（紫・コスト8・魔界）
const ZEKOU = "SD06-016" // 絶甲氷盾（白・アタックステップ終了マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C003).name === "アバタードラゴン・グリーン" && getCard(C003).cost === 4, "BS50-003")
    assert(getCard(C006).name === "冥界の処刑人カルノ" && getCard(C006).cost === 5, "BS50-006")
    assert(getCard(C008).name === "聖仙龍マ・ダクシャ -人態-" && getCard(C008).cost === 6, "BS50-008")
    assert(getCard(C016).name === "シタールドラゴン" && getCard(C016).cost === 3, "BS50-016")
    assert(getCard(C017).name === "魔界従士デスムスカ" && getCard(C017).cost === 3, "BS50-017")
    assert(getCard(C018).name === "ゴッドシーカー 陰陽式鬼" && getCard(C018).cost === 3, "BS50-018")
    assert(getCard(C029).name === "天空勇士ファラ・フィッシャー" && getCard(C029).cost === 3, "BS50-029")
    assert(getCard(C034).name === "武双騎士センチビルド" && getCard(C034).cost === 5, "BS50-034")
    assert(getCard(C039).name === "ゴッドシーカー ヴァーマナ" && getCard(C039).cost === 3, "BS50-039")
    assert(getCard(C047).name === "クリシュナーガ・ギャーラエ" && getCard(C047).cost === 7, "BS50-047")
    assert(getCard(DIRYU_COST7).name === "暴双龍ディラノス" && getCard(DIRYU_COST7).cost === 7, "BS02-X05")
    assert(getCard(DIRYU_COST5).name === "ランスラプトル" && getCard(DIRYU_COST5).cost === 5, "BS01-017")
    assert(getCard(KORYU_OPENER).family.includes("古竜"), "BS48-003は古竜")
    assert(getCard(GW_ZEUS).name === "創界神ゼウス" && getCard(GW_ZEUS).nexusKind === "grandwalker", "BS46-X09")
    assert(getCard(GW_BRAHMA).name === "創造の創界神ブラフマー" && getCard(GW_BRAHMA).nexusKind === "grandwalker", "BS48-X08")
    assert(getCard(SAGA_GREEN).name === "神刃牙ゴッドファング" && getCard(SAGA_GREEN).braveKind === "saga", "BS48-078")
    assert(getCard(SAGA_RED).name === "聖蓮神剣リグ・ヴェーダ" && getCard(SAGA_RED).braveKind === "saga", "BS48-073")
    assert(getCard(BRAVE_GREEN_NORMAL).name === "からくり犬シバ" && getCard(BRAVE_GREEN_NORMAL).type === "brave", "BS10-067")
    assert(getCard(MAKAI_COST8).name === "魔界七将デスペラード" && getCard(MAKAI_COST8).cost === 8, "BS01-X02")
    assert(getCard(ZEKOU).name === "絶甲氷盾" && getCard(ZEKOU).type === "magic", "SD06-016")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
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

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brv = createInstance(braveCardId, s.turn, 0)
    engineAttachBrave(s, pid, host, brv)
    refreshLevelAsOverrides(s)
    return brv
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, `closeFlash pass(${s.priorityPlayer})`)
    }
}

console.log("=== 1. BS50-006 冥界の処刑人カルノ（e1a/e1b: コスト6以上でソウルコア以外4個まで・同名ターン1回） ===")
{
    // 1-1. 動く場面：召喚時にコスト7の地竜を手札に戻し、ソウルコア以外のコア4個が置かれる。同ターンアタック時は再発揮しない
    const s = game("006-e1-ok")
    s.players.p1.hand.push(C006)
    s.players.p1.trashCards.push(DIRYU_COST7)
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "006召喚が成立")
    const karno = s.players.p1.field.spirits.find((sp) => sp.cardId === C006)
    assert(Boolean(karno), "006が場にいる")
    assert(s.players.p1.hand.includes(DIRYU_COST7), "006-e1a: コスト7地竜が手札に戻った")
    assert(karno!.cores === 5, `006-e1a: 召喚1+トラッシュから4=5個（実際:${karno!.cores}）`)
    assert(s.players.p1.soulCore?.zone === "trash", "006-e1a: ソウルコアはトラッシュに残る")
    assert(s.players.p1.trashCores === 2, `006-e1a: トラッシュは1+召喚コスト5-移動4=2個（実際:${s.players.p1.trashCores}）`)

    // 同ターンにアタックしても同名ターン1回のため e1b は発揮しない
    s.players.p1.trashCards.push(DIRYU_COST5)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: karno!.instanceId }) === null, "006アタック")
    assert(!s.players.p1.hand.includes(DIRYU_COST5), "006-e1b: 同名ターン1回のため同ターンアタック時は戻らない")
}
{
    // 1-1b. 動く場面：トラッシュに通常コア2個＋ソウルコア1個のとき、ソウルコアは置かれず2個だけ置かれる
    const s = game("006-e1-exclude-soul")
    const karno = putSpirit(s, "p1", C006, 1)
    s.players.p1.trashCards.push(DIRYU_COST7)
    s.players.p1.trashCores = 3
    s.players.p1.soulCore = { zone: "trash" }
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: karno.instanceId }) === null, "006アタック")
    assert(s.players.p1.hand.includes(DIRYU_COST7), "006-e1b: コスト7地竜が手札に戻った")
    assert(karno.cores === 3, `006-e1b: ソウルコアを除いた2個だけ置かれて1+2=3個（実際:${karno.cores}）`)
    assert(s.players.p1.trashCores === 1 && s.players.p1.soulCore?.zone === "trash", "006-e1b: ソウルコア1個だけトラッシュに残る")
}
{
    // 1-2. 動かない場面：コスト5の地竜を戻したときはコアを置かない
    const s = game("006-e1-lowcost")
    const karno = putSpirit(s, "p1", C006, 1)
    s.players.p1.trashCards.push(DIRYU_COST5)
    s.players.p1.trashCores = 3
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: karno.instanceId }) === null, "006アタック")
    assert(s.players.p1.hand.includes(DIRYU_COST5), "006-e1b: コスト5地竜は手札に戻る")
    assert(karno.cores === 1, `006-e1b: コスト6未満なのでコアは増えない（実際:${karno.cores}）`)
    assert(s.players.p1.trashCores === 3, "006-e1b: トラッシュコアは減らない")
}
{
    // 1-3. 動かない場面：トラッシュに非該当カード（地竜でも創界神アヌビスでもない）しかないとき戻らずコアも増えない
    const s = game("006-e1-nomatch")
    const karno = putSpirit(s, "p1", C006, 1)
    s.players.p1.trashCards.push(C029)
    s.players.p1.trashCores = 3
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: karno.instanceId }) === null, "006アタック")
    assert(!s.players.p1.hand.includes(C029), "006-e1b: 非該当カードは手札に戻らない")
    assert(karno.cores === 1, "006-e1b: コアは増えない")
}

console.log("=== 2. BS50-006 冥界の処刑人カルノ（e2: ネクサス破壊→settleDerived→手元2枚 or フィールドマジック2枚破棄） ===")
{
    // 2-1. 動く場面（対話あり）：相手ネクサス破壊後に手元2枚破棄を選ぶ
    const s = game("006-e2-tegamoto", true)
    const karno = putSpirit(s, "p1", C006, 2) // Lv2
    putNexus(s, "p2", NEXUS_NORMAL, 0)
    s.players.p2.tegamoto.push(VANILLA, DIRYU_COST5, DIRYU_COST7)
    s.players.p2.field.magics.push(createInstance(FIELD_MAGIC, s.turn, 0), createInstance(FIELD_MAGIC, s.turn, 0))
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: karno.instanceId }) === null, "006 Lv2アタック")

    let pickedMode = false
    for (let i = 0; i < 15 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            if (pc.confirm) {
                assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "006-e1b確認をスキップ")
            } else if (opts.some((o) => o.includes("手元"))) {
                pickedMode = true
                assert(s.players.p2.field.nexuses.length === 0, "006-e2: モード選択時点で相手ネクサスは破壊済み")
                const opt = opts.find((o) => o.includes("手元"))!
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, "006-e2: 手元2枚破棄モード選択")
            } else {
                const e2Opt = opts.find((o) => o.includes("破壊")) ?? opts[0]!
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: e2Opt }) === null, "006-e2オプション選択")
            }
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "006-e2: カード選択")
        } else if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "006-e2: 対象選択")
        } else {
            break
        }
    }
    assert(pickedMode, "006-e2: chooseActionMode で選択を挟んだ")
    assert(s.players.p2.field.nexuses.length === 0, "006-e2: 相手ネクサスが破壊された")
    assert(s.players.p2.tegamoto.length === 1, `006-e2: 相手の手元が3→1枚（実際:${s.players.p2.tegamoto.length}）`)
    assert(s.players.p2.field.magics.length === 2, "006-e2: フィールドマジックは減っていない")
}
{
    // 2-2. 動く場面（対話あり）：相手ネクサス破壊後にフィールドマジック2枚破棄を選ぶ
    const s = game("006-e2-fieldmagic", true)
    const karno = putSpirit(s, "p1", C006, 2) // Lv2
    putNexus(s, "p2", NEXUS_NORMAL, 0)
    s.players.p2.tegamoto.push(VANILLA, DIRYU_COST5)
    s.players.p2.field.magics.push(createInstance(FIELD_MAGIC, s.turn, 0), createInstance(FIELD_MAGIC, s.turn, 0))
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: karno.instanceId }) === null, "006 Lv2アタック")

    let pickedMode = false
    for (let i = 0; i < 15 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            if (pc.confirm) {
                assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "006-e1b確認をスキップ")
            } else if (opts.some((o) => o.includes("マジック"))) {
                pickedMode = true
                assert(s.players.p2.field.nexuses.length === 0, "006-e2: モード選択時点で相手ネクサスは破壊済み")
                const opt = opts.find((o) => o.includes("マジック"))!
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) === null, "006-e2: フィールドマジック2枚破棄モード選択")
            } else {
                const e2Opt = opts.find((o) => o.includes("破壊")) ?? opts[0]!
                assert(handleAction(s, pc.pid, { type: "resolveChoice", option: e2Opt }) === null, "006-e2オプション選択")
            }
        } else if (pc.kind === "card") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "006-e2: カード選択")
        } else if (pc.kind === "target") {
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "006-e2: 対象選択")
        } else {
            break
        }
    }
    assert(pickedMode, "006-e2: フィールドマジック破棄モードを選んだ")
    assert(s.players.p2.field.nexuses.length === 0, "006-e2: 相手ネクサスが破壊された")
    assert(s.players.p2.field.magics.length === 0, `006-e2: フィールドマジックが2→0枚（実際:${s.players.p2.field.magics.length}）`)
    assert(s.players.p2.tegamoto.length === 2, "006-e2: 手元は減っていない")
}
{
    // 2-3. 動かない場面：Lv1のときは e2 が発揮しない
    const s = game("006-e2-lv1")
    const karno = putSpirit(s, "p1", C006, 1) // Lv1
    putNexus(s, "p2", NEXUS_NORMAL, 0)
    s.players.p2.tegamoto.push(VANILLA, DIRYU_COST5)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: karno.instanceId }) === null, "006 Lv1アタック")
    assert(s.players.p2.field.nexuses.length === 1, "006-e2: Lv1では相手ネクサスが破壊されない")
    assert(s.players.p2.tegamoto.length === 2, "006-e2: Lv1では相手手元が破棄されない")
}

console.log("=== 3. BS50-034 武双騎士センチビルド（e1: 召喚時コア+2 / e2: 緑1色神話ブレイヴ＋殻人アタックライフ減→トラッシュ・ターン1回） ===")
{
    // 4-1. 動く場面：緑1色神話ブレイヴあり＋Lv2＋殻人アタックでライフ減少→追加1個トラッシュ、2回目はターン1回で不発
    const s = game("034-e2-ok")
    s.players.p1.hand.push(C034)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "034召喚")
    const centi = s.players.p1.field.spirits.find((sp) => sp.cardId === C034)!
    assert(centi.cores === 3, `034-e1: 召喚1+ボイド2=3個（Lv2）（実際:${centi.cores}）`)
    const centi2 = putSpirit(s, "p1", C034, 3)
    putSpirit(s, "p1", SAGA_GREEN, 1) // 緑1色の神話ブレイヴ
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")

    assert(handleAction(s, "p1", { type: "attack", instanceId: centi.instanceId }) === null, "殻人1回目アタック")
    closeFlash(s)
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける1回目")
    assert(s.players.p2.life === 3, `034-e2: ライフ5→4(ダメージ)→3(トラッシュ)（実際:${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 1, `034-e2: 相手トラッシュコア+1（実際:${s.players.p2.trashCores - trashBefore}）`)

    assert(handleAction(s, "p1", { type: "attack", instanceId: centi2.instanceId }) === null, "殻人2回目アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける2回目")
    assert(s.players.p2.life === 2, `034-e2: 2回目はターン1回で不発のためライフ3→2（実際:${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 1, "034-e2: 2回目は相手トラッシュコアが増えない")
}
{
    // 4-2. 動かない場面：緑の通常ブレイヴ（神話ブレイヴではない）しか無いとき
    const s = game("034-e2-normal-brave")
    const centi = putSpirit(s, "p1", C034, 3) // Lv2
    putSpirit(s, "p1", BRAVE_GREEN_NORMAL, 1) // 緑の通常ブレイヴ
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: centi.instanceId }) === null, "アタック")
    closeFlash(s)
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 4, `034-e2: 通常ブレイヴのみでは不発（ライフ:${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore, "034-e2: トラッシュコアは増えない")
}
{
    // 4-3. 動かない場面：赤1色の神話ブレイヴ（緑1色ではない）しか無いとき
    const s = game("034-e2-red-saga")
    const centi = putSpirit(s, "p1", C034, 3) // Lv2
    putSpirit(s, "p1", SAGA_RED, 1) // 赤1色の神話ブレイヴ
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: centi.instanceId }) === null, "アタック")
    closeFlash(s)
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 4, `034-e2: 赤神話ブレイヴのみでは不発（ライフ:${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore, "034-e2: トラッシュコアは増えない")
}

console.log("=== 5. 残りのエントリ発火確認（003・008・016・017・018・029・039・047） ===")
{
    // BS50-003 e3（アクセル）+ e1（手元にある間、手元の創造は相手効果を受けない）
    const s = game("003-e3-e1")
    s.players.p1.hand.push(C003)
    const oppSp = putSpirit(s, "p2", VANILLA, 1) // BP1000 <= 7000
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS50-003-e3" }) === null, "003-e3: アクセル使用成立")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "003-e3: 相手スピリット破壊")
    assert(s.players.p1.tegamoto.includes(C003), "003-e3: 使用後は手元に置かれる")

    // 手元にある C003（系統：創造）が相手の手元破棄効果（C006-e2）を受けないこと
    s.players.p1.tegamoto.push(VANILLA)
    const oppKarno = putSpirit(s, "p2", C006, 2)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppKarno.instanceId }) === null, "相手006アタック")
    assert(s.players.p1.tegamoto.includes(C003), "003-e1: 手元の創造カードは相手効果を受けず残る")
}
{
    // BS50-003 e2a（古竜のオープンで回収）& e2b（赤創界神の《神託》でトラッシュに置かれたとき回収）
    const sA = game("003-e2a")
    sA.players.p1.hand.push(KORYU_OPENER)
    sA.players.p1.deck = [C003, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(sA, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "古竜オープン持ち召喚")
    assert(sA.players.p1.hand.includes(C003), "003-e2a: 古竜の効果でオープンされた003を手札に回収")

    const sB = game("003-e2b")
    sB.players.p1.hand.push(GW_ZEUS)
    sB.players.p1.deck = [C003, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(sB, "p1", { type: "setNexus", handIndex: 0 }) === null, "ゼウス配置で神託")
    assert(sB.players.p1.hand.includes(C003), "003-e2b: 赤創界神の神託でトラッシュに置かれた003を手札に回収")
}
{
    // BS50-008 e1（相手アタック後バースト）& e2（古竜アタック時相手創界神コア2個ボイド）
    const s = game("008-e1-e2")
    placeBurst(s, "p1", C008)
    const oppAtt = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtt.instanceId }) === null, "相手アタックで008バースト発動")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C008), "008-e1: バースト発動後に無償召喚された")

    const s2 = game("008-e2")
    const daksha = putSpirit(s2, "p1", C008, 2) // Lv2・古竜
    const oppGw = putGrandwalker(s2, "p2", GW_ZEUS, 4)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: daksha.instanceId }) === null, "008アタック")
    assert(oppGw.cores === 2, `008-e2: 相手創界神コア4→2（実際:${oppGw.cores}）`)
}
{
    // BS50-016 e1（召喚時デッキ上1枚裏向き手元）& e2（死竜および【転神】創界神アタック中に相手の絶甲氷盾で終了しない）
    const s = game("016-e1-e2")
    s.players.p1.hand.push(C016)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "016召喚（Lv2）")
    assert(s.players.p1.tegamotoFaceDown.length === 1, "016-e1: 裏向き手元1枚")

    const brahma = putGrandwalker(s, "p1", GW_BRAHMA, 4)
    s.players.p2.hand.push(ZEKOU)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    const sitar = s.players.p1.field.spirits.find((sp) => sp.cardId === C016)!
    assert(handleAction(s, "p1", { type: "attack", instanceId: sitar.instanceId }) === null, "016(死竜)アタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手が絶甲氷盾を使用")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.phase === "attack", `016-e2: 絶甲氷盾を使われてもアタックステップが終了しない（phase:${s.phase}）`)

    // 【転神】中の創界神ネクサスのアタックでも終了しないことを確認
    brahma.tenshin = { bp: 3000, until: "turn" }
    s.players.p2.hand.push(ZEKOU)
    assert(handleAction(s, "p1", { type: "attack", instanceId: brahma.instanceId }) === null, "転神ブラフマーがアタック")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手が絶甲氷盾を使用")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.phase === "attack", `016-e2: 転神創界神のアタックでもアタックステップが終了しない（phase:${s.phase}）`)
}
{
    // BS50-017 e1（召喚時1ドロー＋相手Lv2創界神で追加1ドロー）& e2（手札魔界3枚破棄→コア1個ボイド）
    const s = game("017-e1-e2")
    putGrandwalker(s, "p2", GW_ZEUS, 6) // Lv2
    s.players.p1.hand.push(C017, MAKAI_COST8, MAKAI_COST8, MAKAI_COST8)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "017召喚（Lv2）")
    assert(s.players.p1.hand.length === handBefore - 1 + 2, "017-e1: 召喚で-1、2ドローで+2")

    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    const muska = s.players.p1.field.spirits.find((sp) => sp.cardId === C017)!
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: muska.instanceId }) === null, "017 Lv2アタック")
    assert(oppSp.cores === 1, `017-e2: 相手スピリットのコア2→1（実際:${oppSp.cores}）`)
}
{
    // BS50-018 e1b（召喚時に使っていないターンは、アタック時に3枚オープンできる）
    {
        const sAtk = game("018-e1b")
        const oni = createInstance(C018, 0, 1)
        sAtk.players.p1.field.spirits.push(oni)
        sAtk.phase = "attack"
        const deck = sAtk.players.p1.deck.length
        const trash = sAtk.players.p1.trashCards.length
        assert(handleAction(sAtk, "p1", { type: "attack", instanceId: oni.instanceId }) === null, "018-e1b: アタック")
        assert(sAtk.players.p1.deck.length === deck - 3 && sAtk.players.p1.trashCards.length === trash + 3, "018-e1b: 3枚オープンし、該当が無いので3枚とも破棄")
    }
    // BS50-018 e1a/e1b（召喚/アタック時3枚オープン・同名ターン1回）& e2（魔影破棄→1ドロー）
    const s = game("018-e1-e2")
    s.players.p1.hand.push(C018, C018)
    s.players.p1.deck = [C034, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "018召喚")
    assert(s.players.p1.trashCards.length >= 3, "018-e1a: デッキ3枚オープン→該当なしで3枚破棄")

    const shiki = s.players.p1.field.spirits.find((sp) => sp.cardId === C018)!
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: shiki.instanceId }) === null, "018アタック")
    assert(s.players.p1.deck.length === deckBefore - 1, `018-e1b/e2: e1bはターン1回で不発、e2で1ドロー（残り山札:${s.players.p1.deck.length}）`)
}
{
    // BS50-029 e1（召喚時コア+1＋神話ブレイヴありで+1）& e2（Lv2アタック時相手スピリット1体疲労）
    const s = game("029-e1-e2")
    putSpirit(s, "p1", SAGA_GREEN, 1)
    s.players.p1.hand.push(C029)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "029召喚")
    const fara = s.players.p1.field.spirits.find((sp) => sp.cardId === C029)!
    assert(fara.cores === 3, `029-e1: 召喚1+ボイド2=3個（Lv2）（実際:${fara.cores}）`)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: fara.instanceId }) === null, "029 Lv2アタック")
    assert(oppSp.isRested, "029-e2: 相手スピリットが疲労した")
}
{
    // BS50-039 e1（召喚時4枚オープン＋デッキ下）& e2（Lv2重装甲白/青）
    const s = game("039-e1-e2")
    s.players.p1.hand.push(C039)
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "039召喚（Lv2）")
    const vamana = s.players.p1.field.spirits.find((sp) => sp.cardId === C039)!
    assert(s.players.p1.deck.length === 5, "039-e1: 該当なし4枚はデッキ下に戻る")
    assert(hasHeavyArmorAgainst(vamana, ["white"], s), "039-e2: Lv2重装甲白")
    assert(hasHeavyArmorAgainst(vamana, ["blue"], s), "039-e2: Lv2重装甲青")
    assert(!hasHeavyArmorAgainst(vamana, ["red"], s), "039-e2: 赤は防がない")
}
{
    // BS50-047 e1（相手手札/手元合計6枚以上でコスト3）& e2（召喚時バースト破棄＋相手創界神ブレイヴ手札戻し）& e3（Lv2アタック時相手スピリット/ネクサス2つ手札戻し）
    const s = game("047-e1-e2-e3")
    s.players.p1.hand.push(C047)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p2.tegamoto = [VANILLA, VANILLA] // 合計6枚
    assert(effectiveCost(s, "p1", getCard(C047)) === 3, `047-e1: 相手手札+手元6枚以上でコスト3（実際:${effectiveCost(s, "p1", getCard(C047))}）`)

    placeBurst(s, "p2", C008)
    const oppGw = putGrandwalker(s, "p2", GW_ZEUS, 2)
    attachBrave(s, "p2", oppGw, SAGA_RED)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "047召喚（Lv2）")
    assert(!s.players.p2.burst, "047-e2: 相手バースト破棄")
    assert(s.players.p2.field.combinedBraves.length === 0 && s.players.p2.hand.includes(SAGA_RED), "047-e2: 相手創界神のブレイヴが手札に戻った")

    const gyarae = s.players.p1.field.spirits.find((sp) => sp.cardId === C047)!
    putSpirit(s, "p2", VANILLA, 1)
    putNexus(s, "p2", NEXUS_NORMAL, 0)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: gyarae.instanceId }) === null, "047 Lv2アタック")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, "047-e3: 相手スピリットとネクサスが手札に戻った")
}

console.log("すべてのチェックに合格しました 🎉（part2263）")
