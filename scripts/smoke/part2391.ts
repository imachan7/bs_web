// smoke パート2391（BS5253-u06：BS52-005 道化竜アーケオルニドラゴン／BS52-008 ワイズ・ドラゴン／BS52-011 アーマーバット）
// F5253-1（Q8173・Q8174）・F5253-2（Q8178・Q8179）・F5253-3（Q8182）＋ 3枚の全効果節
import {
    act,
    assert,
    createGame,
    getCard,
    putOnField,
    runTurnStart,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { trashSummonableIndices, validateTrashSummon } from "../../server/src/logic/trashSummon"

const ARCHEO = "BS52-005" // 道化竜アーケオルニドラゴン（F5253-1・軽減[神]破壊・赤起幻アタック時）
const WISE = "BS52-008" // ワイズ・ドラゴン（召喚時ネクサス破壊・トラッシュコア移動・F5253-2）
const ARMOR_BAT = "BS52-011" // アーマーバット（F5253-3・ブロックされないスピリットをブロック可能）

const APOLLO_WURM = "BS44-X01" // 太陽神星龍アポロヴルム（アタック時【界放：2】mode0=トラッシュ、mode1=赤創界神）
const APOLLON = "BS44-X07" // 創界神アポローン（赤の創界神ネクサス・系統に「起幻」なし）
const MENES = "BS44-024" // 死蠍王メネスコルピオ（軽減シンボル[神]を持つ紫スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（軽減シンボル[神]を持たない赤スピリット）
const PTERA = "BS28-006" // プテラヴァクセン（コスト5・召喚時ネクサス2つ破壊）
const DRAGSAUR = "BS01-011" // ドラグサウルス（コスト3・召喚時ネクサス1つ破壊）
const BUSTER_SPEAR = "BS01-114" // バスタースピア（フラッシュ：ネクサス1つ破壊のマジック）
const BURNING_FIELD = "BS01-098" // 燃えさかる戦場（通常の赤ネクサス）
const NARASIMHA = "BS21-042" // 十剣聖ナラシンハ（アタック時にLv1からブロックされない効果を発揮）

// 系統：「起幻」を持つ創界神ネクサス（BS52時点のDBには未収録のため、F5253-2の否定検証用に一時登録）
const KIGEN_GW = "TEST-P2391-KIGEN-GW"
const kigenGwDef: CardData = { ...structuredClone(getCard(APOLLON)), cardId: KIGEN_GW, name: "テスト起幻創界神", family: ["創界神", "起幻"], effects: [] }

console.log("=== 前提: 既存カードと新カードの機械確認 ===")
{
    assert(getCard(ARCHEO).name === "道化竜アーケオルニドラゴン", "BS52-005")
    assert(getCard(WISE).name === "ワイズ・ドラゴン", "BS52-008")
    assert(getCard(ARMOR_BAT).name === "アーマーバット", "BS52-011")
    assert(getCard(APOLLO_WURM).name === "太陽神星龍アポロヴルム", "BS44-X01")
    assert(getCard(APOLLON).type === "nexus" && getCard(APOLLON).nexusKind === "grandwalker" && !getCard(APOLLON).family.includes("起幻"), "BS44-X07は起幻なしの創界神ネクサス")
    assert(getCard(MENES).reduction.includes("god"), "BS44-024は軽減シンボル[神]を持つ")
    assert(!getCard(VANILLA).reduction.includes("god"), "BS01-002は軽減シンボル[神]を持たない")
    assert(getCard(PTERA).cost === 5, "BS28-006はコスト5")
    assert(getCard(DRAGSAUR).cost === 3, "BS01-011はコスト3")
    assert(getCard(BUSTER_SPEAR).type === "magic", "BS01-114はマジック")
    assert(getCard(BURNING_FIELD).type === "nexus" && getCard(BURNING_FIELD).nexusKind === "normal", "BS01-098は通常ネクサス")
    assert(getCard(NARASIMHA).name === "十剣聖ナラシンハ", "BS21-042")
}

function makeGame(id: string, interactive = false): GameState {
    const s = createGame(`p2391-${id}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.trashCores = 0
    s.players.p2.trashCores = 0
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

const putSpirit = (s: GameState, pid: PlayerId, cardId: string, cores: number) => putOnField(s, pid, cardId, cores)
const putNexus = (s: GameState, pid: PlayerId, cardId: string, cores: number) => putOnField(s, pid, cardId, cores)

function stepToAttack(s: GameState): void {
    const err = act(s, s.turnPlayer, { type: "nextPhase" })
    assert(err === null, `アタックステップ移行失敗: ${err}`)
    assert(s.phase === "attack", `phase=${s.phase}`)
}

const savedKigenGw = CARD_DB.get(KIGEN_GW)
CARD_DB.set(KIGEN_GW, kigenGwDef)

try {
    // ============================================================================
    // 1. F5253-1（BS52-005-e1）：相手の【界放】で創界神からコアが置かれたとき1コスト召喚＋そのコアをボイド
    // ============================================================================
    console.log("=== 1a. F5253-1（動く）：相手の【界放：2】で創界神から2コア置かれたとき、1コスト召喚しその2コアをボイドへ ===")
    {
        const s = makeGame("f1-pos-auto")
        const wurm = putSpirit(s, "p1", APOLLO_WURM, 3) // Lv2（3コア、軽減シンボル[神]あり）
        const gw = putNexus(s, "p1", APOLLON, 4) // 創界神に4コア
        // トラッシュにコアを置かないことで BS44-X01 の mode0(トラッシュ) は選べず、mode1(赤創界神から2コア) が選ばれる
        s.players.p1.trashCores = 0
        s.players.p2.hand = [ARCHEO]
        s.players.p2.reserve = 4 // 1コスト支払＋維持1コアで十分
        stepToAttack(s)

        const p1ReserveBefore = s.players.p1.reserve
        const reserveBefore = s.players.p2.reserve
        const err = act(s, "p1", { type: "attack", instanceId: wurm.instanceId })
        assert(err === null, `アタック失敗: ${err}`)

        // 創界神から2コア取られた → 4 - 2 = 2
        assert(gw.cores === 2, `創界神の残りコアは2のはず（実測=${gw.cores}）`)
        // BS52-005 が手札から召喚され、1コスト支払(1)＋維持(1)＝2コア減
        assert(!s.players.p2.hand.includes(ARCHEO), "BS52-005は手札から場に出ている")
        const archeoInst = s.players.p2.field.spirits.find((sp) => sp.cardId === ARCHEO)
        assert(archeoInst !== undefined, "p2の場にBS52-005が召喚されている")
        assert(s.players.p2.reserve === reserveBefore - 2, `p2リザーブは固定1コスト+維持1コア消費のはず（前=${reserveBefore}, 後=${s.players.p2.reserve}）`)
        // 【界放】で置かれた2コアがボイドに置かれた後、召喚時効果(BS52-005-e2)で軽減[神]を持つwurmが破壊されるため、
        // p1のトラッシュに行ったコアは元々wurmに乗っていた3コアのみ（5コアではない）
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === wurm.instanceId), "軽減[神]を持つwurmはBS52-005の召喚時効果で破壊される")
        assert(s.players.p1.reserve === p1ReserveBefore + 3, `界放の2コアはボイドに置かれ、破壊でリザーブへ戻ったのは元の3コアのみ（前=${p1ReserveBefore}, 後=${s.players.p1.reserve}）`)
    }

    console.log("=== 1b. F5253-1（対話）：interactiveTargets=true で召喚を断ると置かれた2コアはボイドに行かない ===")
    {
        const s = makeGame("f1-interactive-decline", true)
        const wurm = putSpirit(s, "p1", APOLLO_WURM, 3)
        const gw = putNexus(s, "p1", APOLLON, 4)
        s.players.p1.trashCores = 0
        s.players.p2.hand = [ARCHEO]
        s.players.p2.reserve = 4
        stepToAttack(s)

        const err1 = act(s, "p1", { type: "attack", instanceId: wurm.instanceId })
        assert(err1 === null, `アタック失敗: ${err1}`)
        let sawHandSummonPrompt = false
        for (let guard = 0; guard < 15 && s.pendingChoice !== null; guard++) {
            const pc = s.pendingChoice
            if (pc.pid === "p2" && pc.prompt.includes("道化竜アーケオルニドラゴン")) {
                sawHandSummonPrompt = true
                // 召喚しない（スキップ）を選ぶ
                const e = act(s, "p2", { type: "resolveChoice" })
                assert(e === null, `decline失敗: ${e}`)
                continue
            }
            if (pc.kind === "option" && pc.options && pc.options.length > 0) {
                if (pc.confirm) {
                    // BS44-X01-e3（界放）だけ発動し、e2（破壊）はスキップ
                    const accept = !pc.prompt.includes("破壊")
                    const e = act(s, pc.pid, accept ? { type: "resolveChoice", option: pc.options[0]! } : { type: "resolveChoice" })
                    assert(e === null, `confirm失敗: ${e}`)
                    continue
                }
                const gwOpt = pc.options.find((o) => o.includes("創界神") || o.includes("界放")) ?? pc.options[0]
                const e = act(s, pc.pid, { type: "resolveChoice", option: gwOpt! })
                assert(e === null, `option選択失敗: ${e}`)
                continue
            }
            if (pc.kind === "target" && pc.candidates.length > 0) {
                const e = act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
                assert(e === null, `target選択失敗: ${e}`)
                continue
            }
            break
        }
        assert(sawHandSummonPrompt, "対話モードでp2にBS52-005召喚確認が出た")
        assert(gw.cores === 2, "創界神から2コア移動済み")
        assert(s.players.p2.hand.includes(ARCHEO), "召喚を断ったのでBS52-005は手札に残る")
        assert(wurm.cores === 5, `召喚しなかったので置かれた2コアはボイドに置かれずwurmに5コア残る（実測=${wurm.cores}）`)
    }

    console.log("=== 1c. F5253-1（動かない・Q8173/Q8174）：トラッシュから代わりにコアを置いた【界放】では誘発しない ===")
    {
        const s = makeGame("f1-neg-trash-mode", true)
        const wurm = putSpirit(s, "p1", APOLLO_WURM, 3)
        const gw = putNexus(s, "p1", APOLLON, 4)
        s.players.p1.trashCores = 3 // mode0(トラッシュから2コア) を選べるようにする
        s.players.p2.hand = [ARCHEO]
        s.players.p2.reserve = 4
        stepToAttack(s)

        const err1 = act(s, "p1", { type: "attack", instanceId: wurm.instanceId })
        assert(err1 === null, `アタック失敗: ${err1}`)
        let sawHandSummonPrompt = false
        for (let guard = 0; guard < 15 && s.pendingChoice !== null; guard++) {
            const pc = s.pendingChoice
            if (pc.pid === "p2" && pc.prompt.includes("道化竜アーケオルニドラゴン")) {
                sawHandSummonPrompt = true
                break
            }
            if (pc.kind === "option" && pc.options && pc.options.length > 0) {
                if (pc.confirm) {
                    const accept = !pc.prompt.includes("破壊")
                    const e = act(s, pc.pid, accept ? { type: "resolveChoice", option: pc.options[0]! } : { type: "resolveChoice" })
                    assert(e === null, `confirm失敗: ${e}`)
                    continue
                }
                const trashOpt = pc.options.find((o) => o.includes("トラッシュ")) ?? pc.options.find((o) => o.includes("界放")) ?? pc.options[0]
                const e = act(s, pc.pid, { type: "resolveChoice", option: trashOpt! })
                assert(e === null, `option選択失敗: ${e}`)
                continue
            }
            if (pc.kind === "target" && pc.candidates.length > 0) {
                const e = act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
                assert(e === null, `target選択失敗: ${e}`)
                continue
            }
            break
        }
        assert(!sawHandSummonPrompt, "トラッシュから置いた【界放】ではBS52-005は誘発しない（Q8173・Q8174）")
        assert(gw.cores === 4, "創界神のコアは動いていない")
        assert(wurm.cores === 5, `トラッシュから2コア置かれて5コアになっている（実測=${wurm.cores}）`)
        assert(s.players.p2.hand.includes(ARCHEO), "BS52-005は手札に残る")
    }

    console.log("=== 1d. F5253-1（動かない）：自分の【界放】や、1コスト+維持コア不足では誘発しない ===")
    {
        const s = makeGame("f1-neg-own-kaihou")
        const wurm = putSpirit(s, "p1", APOLLO_WURM, 3)
        putNexus(s, "p1", APOLLON, 4)
        s.players.p1.trashCores = 0
        s.players.p1.hand = [ARCHEO] // 自分（p1）の手札にBS52-005
        s.players.p2.hand = [ARCHEO] // 相手（p2）はリザーブ1しかなく、1コスト＋維持1コアを払えない
        s.players.p2.reserve = 1
        s.players.p2.trashCores = 1
        s.players.p2.soulCore = { zone: "trash" }
        stepToAttack(s)

        const err = act(s, "p1", { type: "attack", instanceId: wurm.instanceId })
        assert(err === null, `アタック失敗: ${err}`)
        assert(s.players.p1.hand.includes(ARCHEO), "自分の【界放】では自分のBS52-005は召喚されない")
        assert(s.players.p2.hand.includes(ARCHEO), "コスト+維持コア不足の相手BS52-005は召喚されない")
        assert(wurm.cores === 5, "置かれた2コアはボイドに置かれない")
    }

    console.log("=== 1e. BS52-005-e2（召喚時：軽減シンボル[神]を持つスピリットのみ破壊） ===")
    {
        const s = makeGame("005-e2")
        s.players.p1.hand = [ARCHEO]
        const menes = putSpirit(s, "p2", MENES, 1) // 軽減[神]あり
        const vanilla = putSpirit(s, "p2", VANILLA, 1) // 軽減[神]なし
        const err = act(s, "p1", { type: "summon", handIndex: 0, level: 1, cores: 1 })
        assert(err === null, `BS52-005召喚失敗: ${err}`)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === menes.instanceId), "軽減[神]を持つメネスコルピオが破壊される")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === vanilla.instanceId), "軽減[神]を持たないロクケラトプスは残る")
    }

    console.log("=== 1f. BS52-005-e3（赤の起幻スピリットアタック時：相手の創界神1コアをボイド＋1ドロー） ===")
    {
        const s = makeGame("005-e3")
        const archeo = putSpirit(s, "p1", ARCHEO, 2) // Lv2（2コア）
        const oppGw = putNexus(s, "p2", APOLLON, 3)
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        stepToAttack(s)

        const handBefore = s.players.p1.hand.length
        const err = act(s, "p1", { type: "attack", instanceId: archeo.instanceId })
        assert(err === null, `アタック失敗: ${err}`)
        assert(oppGw.cores === 2, `相手創界神のコアが1個ボイドに置かれる（実測=${oppGw.cores}）`)
        assert(s.players.p1.hand.length === handBefore + 1, `1枚ドローしている（前=${handBefore}, 後=${s.players.p1.hand.length}）`)
    }

    // ============================================================================
    // 2. F5253-2（BS52-008-e3）＋ BS52-008-e1・e2
    // ============================================================================
    console.log("=== 2a. F5253-2（動く・Q8179）：BS52-008をLv2で召喚した召喚時効果で起幻を持たない創界神ネクサスを破壊できる ===")
    {
        const s = makeGame("f2-pos-q8179")
        s.players.p1.hand = [WISE]
        const oppGw = putNexus(s, "p2", APOLLON, 3) // 起幻なし創界神
        const err = act(s, "p1", { type: "summon", handIndex: 0, level: 2, cores: 2 })
        assert(err === null, `BS52-008 Lv2召喚失敗: ${err}`)
        assert(!s.players.p2.field.grandwalkers.some((n) => n.instanceId === oppGw.instanceId), "Lv2召喚時は起幻を持たない創界神ネクサスを破壊できる（Q8179）")
    }

    console.log("=== 2b. F5253-2（動かない・Q8179）：BS52-008をLv1で召喚した場合は創界神ネクサスを破壊できない ===")
    {
        const s = makeGame("f2-neg-lv1")
        s.players.p1.hand = [WISE]
        const oppGw = putNexus(s, "p2", APOLLON, 3)
        const err = act(s, "p1", { type: "summon", handIndex: 0, level: 1, cores: 1 })
        assert(err === null, `BS52-008 Lv1召喚失敗: ${err}`)
        assert(s.players.p2.field.grandwalkers.some((n) => n.instanceId === oppGw.instanceId), "Lv1召喚時はF5253-2が発揮されず創界神ネクサスは残る（Q8179）")
    }

    console.log("=== 2c. F5253-2（動く・Q8178・対話）：BS52-008 Lv2がいるとき、コスト5スピリットのネクサス2つ破壊で通常ネクサス1＋非起幻創界神1を破壊できる ===")
    {
        const s = makeGame("f2-pos-q8178", true)
        putSpirit(s, "p1", WISE, 2) // Lv2
        s.players.p1.hand = [PTERA] // コスト5・召喚時ネクサス2つ破壊
        const normalNx = putNexus(s, "p2", BURNING_FIELD, 0)
        const normalNx2 = putNexus(s, "p2", BURNING_FIELD, 0) // 候補を3つにして対話選択を発生させる
        const nonKigenGw = putNexus(s, "p2", APOLLON, 2)
        const kigenGw = putNexus(s, "p2", KIGEN_GW, 2) // 系統：「起幻」を持つ創界神ネクサスは対象外

        const err1 = act(s, "p1", { type: "summon", handIndex: 0, level: 1, cores: 1 })
        assert(err1 === null, `プテラヴァクセン召喚失敗: ${err1}`)
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "ネクサス破壊の対象選択待ちになる")
        const cands = s.pendingChoice!.candidates
        assert(cands.includes(normalNx.instanceId) && cands.includes(normalNx2.instanceId), "通常ネクサスが候補に含まれる")
        assert(cands.includes(nonKigenGw.instanceId), "起幻を持たない創界神ネクサスが候補に含まれる（Q8178）")
        assert(!cands.includes(kigenGw.instanceId), "系統：「起幻」を持つ創界神ネクサスは候補に含まれない")

        // 1つ目に通常ネクサス、2つ目に非起幻創界神ネクサスを選ぶ
        const err2 = act(s, "p1", { type: "resolveChoice", instanceId: normalNx.instanceId })
        assert(err2 === null, `1つ目の選択失敗: ${err2}`)
        const err3 = act(s, "p1", { type: "resolveChoice", instanceId: nonKigenGw.instanceId })
        assert(err3 === null, `2つ目の選択失敗: ${err3}`)
        if (s.pendingChoice !== null) {
            const err4 = act(s, "p1", { type: "resolveChoice" })
            assert(err4 === null, `確定失敗: ${err4}`)
        }
        assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === normalNx.instanceId), "通常ネクサス1が破壊された")
        assert(s.players.p2.field.nexuses.some((n) => n.instanceId === normalNx2.instanceId), "選ばれなかった通常ネクサス2は残る")
        assert(!s.players.p2.field.grandwalkers.some((n) => n.instanceId === nonKigenGw.instanceId), "非起幻創界神ネクサスが破壊された")
        assert(s.players.p2.field.grandwalkers.some((n) => n.instanceId === kigenGw.instanceId), "起幻持ち創界神ネクサスは残る")
    }

    console.log("=== 2d. F5253-2（動かない）：コスト4以下スピリット・マジック・相手のコスト5スピリットは創界神を対象にできない ===")
    {
        const s = makeGame("f2-neg-sources")
        putSpirit(s, "p1", WISE, 2) // p1の場にBS52-008 Lv2
        const oppGw = putNexus(s, "p2", APOLLON, 2)
        // コスト3スピリット（ドラグサウルス）
        s.players.p1.hand = [DRAGSAUR, BUSTER_SPEAR]
        const err1 = act(s, "p1", { type: "summon", handIndex: 0, level: 1, cores: 1 })
        assert(err1 === null, `ドラグサウルス召喚失敗: ${err1}`)
        assert(s.players.p2.field.grandwalkers.some((n) => n.instanceId === oppGw.instanceId), "コスト4以下のスピリットでは創界神は破壊できない")

        // マジック（バスタースピア）：通常ネクサスがなく創界神しかいないため対象不在で使用不可
        const err2 = act(s, "p1", { type: "castMagic", handIndex: 0 })
        assert(err2 !== null, "マジックでは創界神ネクサスを対象にできず使用不可")
        assert(s.players.p2.field.grandwalkers.some((n) => n.instanceId === oppGw.instanceId), "マジックでは創界神は破壊できない")

        // 相手のコスト5スピリット（p2側がp1の創界神を破壊しようとする → p1のBS52-008はp2には効かない）
        const ownGw = putNexus(s, "p1", APOLLON, 2)
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.players.p2.hand = [PTERA]
        const err3 = act(s, "p2", { type: "summon", handIndex: 0, level: 1, cores: 1 })
        assert(err3 === null, `p2プテラヴァクセン召喚失敗: ${err3}`)
        assert(s.players.p1.field.grandwalkers.some((n) => n.instanceId === ownGw.instanceId), "相手のコスト5スピリットは自分のBS52-008の付与を受けない")
    }

    console.log("=== 2e. BS52-008-e2（アタックステップ開始時：トラッシュのソウルコア以外5個までを自分の赤起幻へ） ===")
    {
        const s = makeGame("008-e2")
        const wise = putSpirit(s, "p1", WISE, 1) // 赤・起幻
        s.players.p1.trashCores = 6 // 通常コア5＋ソウルコア1
        s.players.p1.soulCore = { zone: "trash" }
        stepToAttack(s)
        assert(wise.cores === 6, `トラッシュのソウルコア以外の5コアがBS52-008に置かれる（実測=${wise.cores}）`)
        assert(s.players.p1.trashCores === 1 && s.players.p1.soulCore?.zone === "trash", `ソウルコア1個だけがトラッシュに残る（trashCores=${s.players.p1.trashCores}, soulCore=${s.players.p1.soulCore?.zone}）`)
    }

    // ============================================================================
    // 3. F5253-3（BS52-011-e1）＋ BS52-011-e2
    // ============================================================================
    console.log("=== 3a. F5253-3（動かない・Q8182）：アタック前のナラシンハはブロックされない効果を発揮していないため召喚できない ===")
    {
        const s = makeGame("f3-neg-before-attack")
        putSpirit(s, "p1", NARASIMHA, 1) // アタック前（unblockable未発揮）
        s.players.p2.trashCards = [ARMOR_BAT]
        s.players.p2.reserve = 5
        stepToAttack(s)
        // フラッシュ状態であっても、ナラシンハがアタック前でブロックされない効果を発揮していないので不可
        s.isFlashTiming = true
        s.priorityPlayer = "p2"
        assert(trashSummonableIndices(s, "p2").length === 0, "アタック前のナラシンハだけではアーマーバットはトラッシュ召喚できない（Q8182）")
        const err = validateTrashSummon(s, "p2", 0, { level: 1, cores: 1 })
        assert(err !== null, "validateTrashSummonもエラーを返す")
    }

    console.log("=== 3b. F5253-3（動く・Q8182）＋ BS52-011-e2：ナラシンハがアタックしたフラッシュに1コスト召喚し、そのままブロックできる ===")
    {
        const s = makeGame("f3-pos-q8182")
        const nara = putSpirit(s, "p1", NARASIMHA, 1) // Lv1、アタック時に「Lv1の相手からブロックされない」を発揮
        const normalBlocker = putSpirit(s, "p2", VANILLA, 1) // Lv1（ナラシンハをブロックできない）
        s.players.p2.trashCards = [ARMOR_BAT]
        s.players.p2.reserve = 5
        stepToAttack(s)

        const errAtk = act(s, "p1", { type: "attack", instanceId: nara.instanceId })
        assert(errAtk === null, `ナラシンハのアタック失敗: ${errAtk}`)
        assert(s.isFlashTiming && s.priorityPlayer === "p2", `防御側p2のフラッシュになる（isFlash=${s.isFlashTiming}, prio=${s.priorityPlayer}）`)

        // トラッシュ召喚候補にアーマーバットが入る
        assert(trashSummonableIndices(s, "p2").includes(0), "相手アタックステップのフラッシュでBS52-011がトラッシュ召喚可能")

        // 固定1コスト支払＋維持1コア＝合計2コア消費して召喚（本来のコスト0ではない！）
        const reserveBefore = s.players.p2.reserve
        const errSum = act(s, "p2", { type: "summonFromTrash", trashIndex: 0, level: 1, cores: 1 })
        assert(errSum === null, `BS52-011トラッシュ召喚失敗: ${errSum}`)
        assert(s.players.p2.reserve === reserveBefore - 2, `1コスト支払+維持1コア=2コア消費のはず（前=${reserveBefore}, 後=${s.players.p2.reserve}）`)
        const bat = s.players.p2.field.spirits.find((sp) => sp.cardId === ARMOR_BAT)
        assert(bat !== undefined, "BS52-011が場に出ている")

        // フラッシュをパスしてブロックステップへ進み、通常Lv1はブロック不可・BS52-011はブロック可能を確認する
        const ePass1 = act(s, "p1", { type: "pass" })
        assert(ePass1 === null, `p1 pass失敗: ${ePass1}`)
        const ePass2 = act(s, "p2", { type: "pass" })
        assert(ePass2 === null, `p2 pass失敗: ${ePass2}`)
        const eNormalBlock = act(s, "p2", { type: "block", instanceId: normalBlocker.instanceId })
        assert(eNormalBlock !== null, "通常Lv1スピリットはナラシンハをブロックできない")
        const eBatBlock = act(s, "p2", { type: "block", instanceId: bat!.instanceId })
        assert(eBatBlock === null, `BS52-011はブロックされないナラシンハをブロックできる（BS52-011-e2）: ${eBatBlock}`)
    }

    console.log("=== 3c. F5253-3（動かない）：自分のアタックステップ／コア不足（1コアのみ）ではトラッシュ召喚できない ===")
    {
        // 1) コア不足（リザーブ1コアのみ：固定1コスト＋維持1コア＝2コア足りない）
        const s1 = makeGame("f3-neg-low-cores")
        const nara = putSpirit(s1, "p1", NARASIMHA, 1)
        s1.players.p2.trashCards = [ARMOR_BAT]
        s1.players.p2.reserve = 1
        s1.players.p2.trashCores = 1
        s1.players.p2.soulCore = { zone: "trash" }
        stepToAttack(s1)
        const errAtk = act(s1, "p1", { type: "attack", instanceId: nara.instanceId })
        assert(errAtk === null, `アタック失敗: ${errAtk}`)
        assert(trashSummonableIndices(s1, "p2").length === 0, "固定1コスト+維持1コアが払えないときは召喚不可")
        assert(validateTrashSummon(s1, "p2", 0, { level: 1, cores: 1 }) !== null, "validateTrashSummonも拒否する")

        // 2) 自分のアタックステップ（turn:"opponent" 不一致）
        const s2 = makeGame("f3-neg-own-turn")
        const ownAtk = putSpirit(s2, "p1", VANILLA, 1)
        const oppNara = putSpirit(s2, "p2", NARASIMHA, 1)
        s2.timedEffects.push({
            ownerPid: "p2",
            target: { kind: "instance", instanceId: oppNara.instanceId },
            until: "turn",
            content: [{ type: "unblockable", opponentOnly: true }],
        })
        s2.players.p1.trashCards = [ARMOR_BAT]
        s2.players.p1.reserve = 5
        stepToAttack(s2)
        act(s2, "p1", { type: "attack", instanceId: ownAtk.instanceId })
        act(s2, "p2", { type: "pass" }) // p1にフラッシュ優先権を渡す
        assert(s2.isFlashTiming && s2.priorityPlayer === "p1", "p1のフラッシュタイミング")
        assert(trashSummonableIndices(s2, "p1").length === 0, "自分のアタックステップではトラッシュ召喚できない")
    }
} finally {
    if (savedKigenGw === undefined) CARD_DB.delete(KIGEN_GW)
    else CARD_DB.set(KIGEN_GW, savedKigenGw)
}

console.log("=== ALL PART 2391 PASSED ===")
