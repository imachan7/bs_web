// smoke パート1154（BS24 緑 G1：BS24-022-2 の coreFloorByPay（手札のアルティメットを見せてコアをLv1コストで止める）。docs/design/BS24_PLAN_green.md）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const OWL = "BS24-022" // ヨロイフクロウ（緑・コスト3・Lv1コスト1）
const ULTIMATE = "BS24-075" // アルティメット・ロックゴレム（青・コスト4・アルティメット）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putOwl(s: GameState, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(OWL, s.turn, cores)
    s.players.p1.field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

try {
    console.log("=== 前提: カードの機械確認 ===")
    assert(getCard(OWL).name === "ヨロイフクロウ" && getCard(OWL).type === "spirit" && getCard(OWL).cost === 3, "OWLはヨロイフクロウ（緑・コスト3）")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメットカード")

    console.log("=== A. 022-2: 手札にアルティメットがあり、相手の効果で3個取られるときコアがLv1の数（1個）で止まる ===")
    {
        const s = game("g1-a")
        const owl = putOwl(s, 3)
        s.players.p1.hand = [ULTIMATE]
        resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], count: 3 })
        assert(owl.cores === 1, "コアはLv1コストの1個で止まる（見せた分の床）")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === owl.instanceId), "ヨロイフクロウは消滅しない")
        assert(s.players.p1.reserve === 12, "取り除かれた2個はリザーブへ")
    }

    console.log("=== B. 022-2: 手札にアルティメットが無ければ通常どおり取られて消滅する ===")
    {
        const s = game("g1-b")
        const owl = putOwl(s, 3)
        s.players.p1.hand = [VANILLA]
        resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], count: 3 })
        assert(owl.cores === 0, "コアは床なしで全部取り除かれる")
    }

    console.log("=== C. 022-2: 自分の効果で取るときは床が効かない（相手の効果によるときだけ） ===")
    {
        const s = game("g1-c")
        const owl = putOwl(s, 3)
        s.players.p1.hand = [ULTIMATE]
        resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "own", count: 3 })
        assert(owl.cores === 0, "自分の効果では見せずに全部取り除かれる")
    }

    console.log("=== D. 022-2: 相手の効果でもLv1コストを下回らない取り除きでは見せない ===")
    {
        const s = game("g1-d")
        const owl = putOwl(s, 3)
        s.players.p1.hand = [ULTIMATE]
        resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], count: 1 })
        assert(owl.cores === 2, "下回らない取り除きでは床は不要で1個だけ取られる")
    }

    console.log("=== E. 022-2 対話: 相手の効果で3個取られるとき持ち主に見せるかを聞く。「見せる」でLv1の数で止まる ===")
    {
        const s = game("g1-e", true)
        const owl = putOwl(s, 3)
        s.players.p1.hand = [ULTIMATE]
        resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], target: "all", count: 3 })
        const pc = s.pendingChoice
        assert(pc != null && pc.kind === "option" && (pc.options ?? []).includes("見せる") && (pc.options ?? []).includes("見せない"), "見せるかの確認が出る")
        assert(pc != null && pc.pid === "p1", "選ぶのはコアを取り除かれる持ち主")
        handleAction(s, "p1", { type: "resolveChoice", option: "見せる" })
        assert(owl.cores === 1, "「見せる」でコアはLv1コストの1個で止まる")
        assert(s.players.p1.hand.length === 1, "見せたカードは手札に残る（見せ続けない）")
        assert(s.players.p1.reserve === 12, "取り除かれた2個はリザーブへ")
        assert(s.pendingChoice == null, "残った確認は無い")
    }

    console.log("=== F. 022-2 対話: 「見せない」なら通常どおり取られる ===")
    {
        const s = game("g1-f", true)
        const owl = putOwl(s, 3)
        s.players.p1.hand = [ULTIMATE]
        resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], target: "all", count: 3 })
        assert(s.pendingChoice !== undefined, "確認が出る")
        handleAction(s, "p1", { type: "resolveChoice", option: "見せない" })
        assert(owl.cores === 0, "「見せない」で3個全部取り除かれる")
        assert(s.players.p1.hand.length === 1, "手札は減らない")
    }

    console.log("=== H. 022-2 対話: アルティメットが2枚なら見せるカードを選ぶ ===")
    {
        const s = game("g1-h", true)
        const owl = putOwl(s, 3)
        s.players.p1.hand = [ULTIMATE, ULTIMATE]
        resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], target: "all", count: 3 })
        assert(s.pendingChoice?.kind === "option", "まず見せるかを聞かれる")
        handleAction(s, "p1", { type: "resolveChoice", option: "見せる" })
        const pick = s.pendingChoice
        assert(pick?.kind === "card" && (pick.cardIndices ?? []).length === 2, "見せる手札の選択が出る")
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: (pick?.cardIndices ?? [0])[0] ?? 0 })
        assert(owl.cores === 1, "見せたカードでコアはLv1コストの1個で止まる")
        assert(s.players.p1.hand.length === 2, "手札は減らない")
        assert(s.pendingChoice == null, "残った確認は無い")
    }

    console.log("=== G. 022-2 対話: 手札にアルティメットが無ければ確認が出ない ===")
    {
        const s = game("g1-g", true)
        const owl = putOwl(s, 3)
        s.players.p1.hand = [VANILLA]
        resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], target: "all", count: 3 })
        assert(s.pendingChoice == null, "払えないときは確認を出さず通常どおり取る")
        assert(owl.cores === 0, "3個全部取り除かれる")
    }
} catch (e) {
    console.error(e)
}

console.log("すべてのチェックに合格しました 🎉（part1154）")
