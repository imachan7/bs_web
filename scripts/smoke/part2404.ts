// smoke パート2404（BS5253 u17: BS53-046・BS53-056・BS53-057 / F5253-31・F5253-32・F5253-33）
import { instCostCantAct } from "../../shared/rules"
import {
    assert,
    createGame,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const CHELSEA = "BS53-046" // ドルイドの睡魔女チェルシー（黄・スピリット・コスト3）
const VIHAAN = "BS53-056" // ゴッドシーカー WBS専属実況者ヴィハーン（青・スピリット・コスト3）
const AARUSH = "BS53-057" // WBS新人レスラー アールシュ（青・スピリット・コスト3）
const VANILLA1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SPIRIT3 = "BS01-008" // メタルバーン（赤・コスト3・バニラ）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（コスト4）
const ULT5 = "BS24-059" // アルティメット・プテラトマホーク（コスト5）
const ULT6 = "BS24-063" // アルティメット・ズ・ガイン（コスト6）
const ULT7 = "BS24-064" // アルティメット・ケツァルカトル（コスト7）
const ULT8 = "BS25-X03" // アルティメット・ガイ・アスラ（コスト8）
const ALEX = "BS43-071" // 選ばれし探索者アレックス（セット時耐性・ライフ減少バースト）
const BLUE_KIGEN = "BS44-XX01" // 世界龍グラン・ロロ・ドラゴン（青・起幻/化神）
const GW_BASE = "BS44-X07" // 創界神アポローン（カード名上書きで創界神ラクシュミーの代用）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CHELSEA).name === "ドルイドの睡魔女チェルシー" && getCard(CHELSEA).cost === 3, "BS53-046確認")
    assert(getCard(VIHAAN).name === "ゴッドシーカー WBS専属実況者ヴィハーン" && getCard(VIHAAN).cost === 3, "BS53-056確認")
    assert(getCard(AARUSH).name === "WBS新人レスラー アールシュ" && getCard(AARUSH).cost === 3, "BS53-057確認")
    assert(getCard(SPIRIT3).cost === 3 && getCard(SPIRIT3).type === "spirit", "BS01-008はコスト3スピリット")
    assert(getCard(ULT4).cost === 4 && getCard(ULT4).type === "ultimate", "BS24-058はコスト4アルティメット")
    assert(getCard(ULT5).cost === 5 && getCard(ULT5).type === "ultimate", "BS24-059はコスト5アルティメット")
    assert(getCard(ULT6).cost === 6 && getCard(ULT6).type === "ultimate", "BS24-063はコスト6アルティメット")
    assert(getCard(ULT7).cost === 7 && getCard(ULT7).type === "ultimate", "BS24-064はコスト7アルティメット")
    assert(getCard(ULT8).cost === 8 && getCard(ULT8).type === "ultimate", "BS25-X03はコスト8アルティメット")
    assert(getCard(ALEX).name === "選ばれし探索者アレックス", "BS43-071確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA1)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA1)
    return s
}

console.log("=== 1. BS53-046-e1〜e5: 本来コスト3スピリット/4・6・8アルティメット行動不可 & Lv2自身アタック不可 ===")
{
    const s = game("046-constraints")
    const chelsea = putOnField(s, "p1", CHELSEA, 2) // Lv2
    const oppSp3 = putOnField(s, "p2", SPIRIT3, 1)
    const oppU4 = putOnField(s, "p2", ULT4, 1)
    const oppU5 = putOnField(s, "p2", ULT5, 1)
    const oppU6 = putOnField(s, "p2", ULT6, 1)
    const oppU7 = putOnField(s, "p2", ULT7, 1)
    const oppU8 = putOnField(s, "p2", ULT8, 1)
    s.phase = "attack"
    refreshLevelAsOverrides(s)

    assert(instCostCantAct(s, oppSp3), "本来コスト3の相手スピリットは行動不可")
    assert(instCostCantAct(s, oppU4), "本来コスト4の相手アルティメットは行動不可")
    assert(instCostCantAct(s, oppU6), "本来コスト6の相手アルティメットは行動不可")
    assert(instCostCantAct(s, oppU8), "本来コスト8の相手アルティメットは行動不可")
    assert(!instCostCantAct(s, oppU5), "本来コスト5の相手アルティメットは行動可")
    assert(!instCostCantAct(s, oppU7), "本来コスト7の相手アルティメットは行動可")

    // Lv2 チェルシー自身はアタック不可（e5）
    const atkRes = handleAction(s, "p1", { type: "attack", instanceId: chelsea.instanceId })
    assert(atkRes !== null, "Lv2のBS53-046自身はアタックできない")
}

console.log("=== 2. F5253-31 (BS53-046-e6): 破壊時ライフ1個を置いて疲労で残り、アレックスのバーストは発動できるが効果発揮しない (Q8379・対話あり) ===")
{
    const s = game("046-revive-burst", true)
    const chelsea = putOnField(s, "p1", CHELSEA, 2) // Lv2
    const oppSrc = putOnField(s, "p2", SPIRIT3, 1)
    placeBurst(s, "p1", ALEX)
    const lifeBefore = s.players.p1.life
    const handBefore = s.players.p1.hand.length
    const reserveBefore = s.players.p1.reserve

    // 相手の効果でチェルシーを破壊
    destroySpirit(s, "p1", chelsea.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceInstanceId: oppSrc.instanceId })

    // 1. 残るかの確認に「残る」と答える
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "残るかの確認待ちが出る")
    const stayOpt = s.pendingChoice!.options![0]!
    handleAction(s, "p1", { type: "resolveChoice", option: stayOpt })

    // ライフが1減り、チェルシーは疲労状態でフィールドに残り、コアは+1されている
    assert(s.players.p1.life === lifeBefore - 1, "ライフが1減る")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === chelsea.instanceId), "チェルシーはフィールドに残る")
    assert(chelsea.isRested === true, "疲労状態で残る")
    assert(chelsea.cores === 3, "ライフのコア1個が自身に置かれる")

    // 2. Q8379: セット中耐性のあるアレックスのバーストは発動できる（確認待ちが出る）
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "バースト発動の確認待ちが出る（発動自体は止めない）")
    const burstOpt = s.pendingChoice!.options![0]!
    handleAction(s, "p1", { type: "resolveChoice", option: burstOpt })

    // バーストは発動してトラッシュへ行くが、バースト効果（ドロー・コア増加・召喚等）は発揮しない
    assert(s.players.p1.burst === null, "発動したバーストはセットエリアから離れる")
    assert(s.players.p1.trashCards.includes(ALEX), "効果を発揮せずトラッシュに置かれる")
    assert(s.players.p1.hand.length === handBefore, "アレックスのドロー効果は発揮しない")
    assert(s.players.p1.reserve === reserveBefore, "アレックスのコア増加効果は発揮しない")
}

console.log("=== 3. BS53-046-e6: 手札戻しでも残れる (Q8378) & ライフ0・辞退では離れる ===")
{
    // 手札戻しでも残れる
    const s = game("046-bounce-stay", false)
    const chelsea = putOnField(s, "p1", CHELSEA, 2)
    const oppSrc = putOnField(s, "p2", SPIRIT3, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, chelsea.instanceId)
    assert(s.players.p1.life === lifeBefore - 1, "手札戻しでもライフ1を払って残る")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === chelsea.instanceId), "手札に戻らずフィールドに残る")
    assert(chelsea.isRested === true, "疲労状態で残る")

    // 辞退（任意）すると離れる
    const sDecline = game("046-decline", true)
    const c2 = putOnField(sDecline, "p1", CHELSEA, 2)
    const o2 = putOnField(sDecline, "p2", SPIRIT3, 1)
    destroySpirit(sDecline, "p1", c2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceInstanceId: o2.instanceId })
    assert(sDecline.pendingChoice?.kind === "option", "任意の確認が出る")
    handleAction(sDecline, "p1", { type: "resolveChoice" })
    assert(!sDecline.players.p1.field.spirits.some((sp) => sp.instanceId === c2.instanceId), "辞退したら破壊される")

    // ライフ0なら払えず離れる
    const sZero = game("046-zero-life", false)
    const c3 = putOnField(sZero, "p1", CHELSEA, 2)
    const o3 = putOnField(sZero, "p2", SPIRIT3, 1)
    sZero.players.p1.life = 0
    destroySpirit(sZero, "p1", c3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceInstanceId: o3.instanceId })
    assert(!sZero.players.p1.field.spirits.some((sp) => sp.instanceId === c3.instanceId), "ライフ0では残れない")
}

console.log("=== 4. BS53-056-e1: 召喚時3枚オープン→青の起幻/化神を手札・残り破棄 ===")
{
    const s = game("056-summon", false)
    s.players.p1.hand = [VIHAAN]
    s.players.p1.deck = [BLUE_KIGEN, VANILLA1, VANILLA1, ...s.players.p1.deck]
    const res = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(res === null, "ヴィハーン召喚成功")
    assert(s.players.p1.hand.includes(BLUE_KIGEN), "対象の青・起幻/化神を手札に加える")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA1).length === 2, "残り2枚は破棄される")
}

console.log("=== 5. F5253-32 (BS53-056-e2): 手札から手元置きでコア+1・手元→トラッシュは不発 (Q8398)・同名ターン1回 (Q8397) ===")
{
    const s = game("056-tegamoto-and-once", false)
    const v1 = putOnField(s, "p1", VIHAAN, 2) // Lv2
    const v2 = putOnField(s, "p1", VIHAAN, 2) // 2体目のLv2ヴィハーン
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.hand = [AARUSH, AARUSH]
    s.players.p1.tegamoto = [AARUSH]

    // Q8398: 手元からトラッシュに置かれても発動しない
    resolveAction(s, "p1", v1, { type: "moveCards", from: "tegamoto", dest: "trash", count: 1 })
    assert(v1.cores === 2 && v2.cores === 2, "Q8398: 手元→トラッシュでは発動しない")

    // 手札から手元に置かれたとき発動（v1 にコア+1）
    resolveAction(s, "p1", v1, { type: "moveCards", from: "hand", dest: "tegamoto", count: 1 })
    assert(v1.cores + v2.cores === 5, "手札から手元に置かれたときボイドからコア+1")

    // Q8397: 同じターンの2回目は別個体のヴィハーンでも発動しない
    resolveAction(s, "p1", v1, { type: "moveCards", from: "hand", dest: "tegamoto", count: 1 })
    assert(v1.cores + v2.cores === 5, "Q8397: 同名ターン1回のため2回目は発動しない")
}

console.log("=== 6. F5253-33 (BS53-057-e1/e2) + Q8399 + Q8400: アールシュのアタック時破棄→別アールシュ有償召喚＋相手破壊＋ヴィハーン誘発 ===")
{
    const s = game("057-q8399-q8400", true)
    const attacker = putOnField(s, "p1", AARUSH, 3) // Lv2 (cores 3)
    const vihaan = putOnField(s, "p1", VIHAAN, 2) // Lv2
    const oppTarget = putOnField(s, "p2", SPIRIT3, 1) // コスト3（コスト5以下）
    s.players.p1.hand = [AARUSH]
    s.players.p1.reserve = 5
    s.phase = "attack"
    s.turnPlayer = "p1"

    const atkRes = handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(atkRes === null, "アールシュのアタック宣言成功")

    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "card") {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else if (pc.orderPick) {
            handleAction(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else {
            handleAction(s, pc.pid, { type: "resolveChoice" })
        }
    }

    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "Q8399: コスト5以下の相手スピリットが破壊される")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === AARUSH).length === 2, "F5253-33: 破棄されるアールシュがトラッシュに置くかわりに召喚される")
    assert(!s.players.p1.trashCards.includes(AARUSH), "召喚されたアールシュはトラッシュに無い")
    assert(vihaan.cores === 3, "Q8400: 召喚に置き換わっても「手札から破棄された」としてヴィハーンのコア+1が発揮する")
}

console.log("=== 7. F5253-33: 創界神ラクシュミーの効果で破棄されたとき召喚可／相手・非WBSスピリット効果では不可 ===")
{
    // 自分の「創界神ラクシュミー」の効果で破棄 → 召喚できる
    const sLak = game("057-lakshmi", false)
    const gw = putOnField(sLak, "p1", GW_BASE, 3)
    gw.namesAsContinuous = ["創界神ラクシュミー"]
    sLak.players.p1.hand = [AARUSH]
    sLak.players.p1.reserve = 5
    resolveAction(sLak, "p1", gw, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(sLak.players.p1.field.spirits.some((sp) => sp.cardId === AARUSH), "創界神ラクシュミーの効果による破棄で召喚できる")

    // WBSを含まない自分のスピリットの効果で破棄 → 召喚できない
    const sNonWbs = game("057-non-wbs", false)
    const nonWbs = putOnField(sNonWbs, "p1", SPIRIT3, 1)
    sNonWbs.players.p1.hand = [AARUSH]
    sNonWbs.players.p1.reserve = 5
    resolveAction(sNonWbs, "p1", nonWbs, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(!sNonWbs.players.p1.field.spirits.some((sp) => sp.cardId === AARUSH), "非WBSの自分のスピリットの効果では召喚できない")
    assert(sNonWbs.players.p1.trashCards.includes(AARUSH), "そのままトラッシュに置かれる")

    // 相手の効果で破棄 → 召喚できない
    const sOpp = game("057-opp", false)
    const oppWbs = putOnField(sOpp, "p2", AARUSH, 1)
    sOpp.players.p1.hand = [AARUSH]
    sOpp.players.p1.reserve = 5
    resolveAction(sOpp, "p2", oppWbs, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(!sOpp.players.p1.field.spirits.some((sp) => sp.cardId === AARUSH), "相手の効果では召喚できない")
    assert(sOpp.players.p1.trashCards.includes(AARUSH), "そのままトラッシュに置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part2404）")
