// smoke パート2292（#2544：裏向き手元・手元のネクサス配置。Q648・Q649）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { handUsageOptions, tegamotoFaceDownUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const SHIVA = "BS48-X09" // 破壊の創界神シヴァ（紫・ネクサス・コスト2）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const BRAVE = "BS12-057" // ハイドランディア（ブレイヴ・コスト2）
const MAGIC = "BS01-118" // コールオブロスト（赤・マジック・コスト4）
const ORACLE_TARGET = "BS48-027" // 破壊魔龍マヘシュヴァラ（紫・スピリット・コスト6・死竜）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHIVA).name === "破壊の創界神シヴァ" && getCard(SHIVA).type === "nexus" && getCard(SHIVA).cost === 2, "SHIVAはコスト2のネクサス")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus" && getCard(NEXUS).cost === 3, "NEXUSはコスト3のネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはスピリット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p1.tegamoto = []
    s.players.p1.tegamotoFaceDown = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

console.log("=== 1. 裏向き手元の創界神ネクサス（シヴァ）を配置できる ===")
{
    const s = game("faceDownShiva")
    s.players.p1.tegamotoFaceDown = [SHIVA]
    const opts = tegamotoFaceDownUsageOptions(s, "p1", 0)
    const opt = opts.find((o) => o.kind === "summon")
    assert(opt !== undefined && opt.label === "配置する" && opt.usable && opt.action.type === "setNexus" && opt.action.fromTegamotoFaceDown === true, "裏向き手元のシヴァに「配置する」が出て使える")
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, fromTegamotoFaceDown: true })
    assert(err === null, `裏向き手元からシヴァを配置できる（${err}）`)
    assert(s.players.p1.field.grandwalkers.some((n) => n.cardId === SHIVA), "シヴァがフィールドに出ている")
    assert(s.players.p1.tegamotoFaceDown.length === 0, "裏向き手元から抜けている")
    assert(s.players.p1.reserve === 8, "コスト2をリザーブから払った")
}

console.log("=== 2. 裏向き手元の通常ネクサスをLv2で配置できる ===")
{
    const s = game("faceDownNexus")
    s.players.p1.tegamotoFaceDown = [NEXUS]
    const opt = tegamotoFaceDownUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt !== undefined && opt.label === "配置する" && opt.usable, "裏向き手元の通常ネクサスにも「配置する」が出る")
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, level: 2, fromTegamotoFaceDown: true })
    assert(err === null, `裏向き手元から通常ネクサスをLv2で配置できる（${err}）`)
    const inst = s.players.p1.field.nexuses.find((n) => n.cardId === NEXUS)
    assert(inst !== undefined && inst.cores === 2, "Lv2分のコア2個を置いて配置した")
    assert(s.players.p1.reserve === 5, "コスト3＋置くコア2個を払った")
}

console.log("=== 3. 表向き手元のネクサスは手札の同じ添字と取り違えずに配置できる ===")
{
    const s = game("tegamotoNexus")
    s.players.p1.hand = [VANILLA]
    s.players.p1.tegamoto = [NEXUS]
    const opt = tegamotoUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt !== undefined && opt.label === "配置する" && opt.usable && opt.action.type === "setNexus" && opt.action.fromTegamoto === true, "手元のネクサスに「配置する」が出て使える")
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, fromTegamoto: true })
    assert(err === null, `手元からネクサスを配置できる（${err}）`)
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === NEXUS), "手元のネクサスがフィールドに出ている")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "手札のカードは残っている")
    assert(s.players.p1.tegamoto.length === 0, "手元から抜けている")
}

console.log("=== 4. コア不足では出ず、サーバーも拒否する ===")
{
    const s = game("noCores")
    s.players.p1.reserve = 0
    s.players.p1.tegamotoFaceDown = [SHIVA]
    const opt = tegamotoFaceDownUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt !== undefined && !opt.usable && !opt.usableField, "コア不足では配置が使える表示にならない")
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, fromTegamotoFaceDown: true })
    assert(err !== null, "コア不足の配置はサーバーが拒否する")
    assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.field.nexuses.length === 0, "拒否されてもカードは裏向き手元に残る")
}

console.log("=== 5. タイミング外（相手ターン）では出ず、サーバーも拒否する ===")
{
    const s = game("wrongTiming")
    s.turnPlayer = "p2"
    s.players.p1.tegamotoFaceDown = [SHIVA]
    const opt = tegamotoFaceDownUsageOptions(s, "p1", 0).find((o) => o.kind === "summon")
    assert(opt !== undefined && opt.denial !== null && !opt.usable, "相手ターンでは配置に理由が付いて使えない")
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, fromTegamotoFaceDown: true })
    assert(err !== null, "相手ターンの配置はサーバーが拒否する")
    assert(s.players.p1.tegamotoFaceDown.length === 1, "拒否されてもカードは裏向き手元に残る")
}

console.log("=== 6. AI列挙に手元・裏向き手元の配置が出て、そのまま実行できる ===")
{
    const s = game("aiMoves")
    s.players.p1.tegamoto = [NEXUS]
    s.players.p1.tegamotoFaceDown = [SHIVA]
    const moves = enumerateLegalMoves(s, "p1").map((m) => m.action)
    const tegMove = moves.find((a) => a.type === "setNexus" && a.fromTegamoto === true)
    const fdMove = moves.find((a) => a.type === "setNexus" && a.fromTegamotoFaceDown === true)
    assert(tegMove !== undefined, "AI列挙に手元からの配置が出る")
    assert(fdMove !== undefined, "AI列挙に裏向き手元からの配置が出る")
    if (fdMove !== undefined) {
        const err = handleAction(s, "p1", fdMove)
        assert(err === null && s.players.p1.field.grandwalkers.some((n) => n.cardId === SHIVA), `AIの裏向き手元配置手がそのまま通る（${err}）`)
    }
}

console.log("=== 7. 手札からの配置は従来どおり ===")
{
    const s = game("handNexus")
    s.players.p1.hand = [NEXUS]
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(err === null && s.players.p1.field.nexuses.some((n) => n.cardId === NEXUS) && s.players.p1.hand.length === 0, "手札からネクサスを配置できる")
}


console.log("=== 8. 総当たり: 種類×場所で一覧が空でなく、action をそのまま渡してそのカードが使われる ===")
{
    const kinds: { label: string; cardId: string; type: string }[] = [
        { label: "スピリット", cardId: VANILLA, type: "spirit" },
        { label: "アルティメット", cardId: ULTIMATE, type: "ultimate" },
        { label: "ブレイヴ", cardId: BRAVE, type: "brave" },
        { label: "通常ネクサス", cardId: NEXUS, type: "nexus" },
        { label: "創界神ネクサス", cardId: SHIVA, type: "nexus" },
        { label: "マジック", cardId: MAGIC, type: "magic" },
    ]
    for (const { label, cardId, type } of kinds) {
        assert(getCard(cardId).type === type, `${label} ${cardId} の種別`)
        for (const zone of ["hand", "tegamoto", "tegamotoFaceDown"] as const) {
            const s = game(`matrix-${cardId}-${zone}`)
            // アルティメットの召喚条件（赤の自分のスピリット1体以上）を満たしておく
            s.players.p1.field.spirits.push(createInstance(VANILLA, s.turn, 1))
            refreshLevelAsOverrides(s)
            const other = cardId === VANILLA ? NEXUS : VANILLA
            if (zone === "hand") s.players.p1.hand = [cardId]
            else {
                // 手札の同じ番号に別カードを置き、出どころを取り違えたら分かるようにする
                s.players.p1.hand = [other]
                s.players.p1[zone] = [cardId]
            }
            const options = zone === "hand" ? handUsageOptions(s, "p1", 0) : zone === "tegamoto" ? tegamotoUsageOptions(s, "p1", 0) : tegamotoFaceDownUsageOptions(s, "p1", 0)
            assert(options.length > 0, `${label}×${zone}: 使い方一覧が空でない`)
            const opt = options.find((o) => o.usable || o.usableField)
            assert(opt !== undefined, `${label}×${zone}: 使える項目がある`)
            if (opt === undefined) continue
            const err = handleAction(s, "p1", opt.action)
            assert(err === null, `${label}×${zone}: 一覧の action をそのまま渡して通る（${err}）`)
            const zoneAfter = zone === "hand" ? s.players.p1.hand : s.players.p1[zone]
            assert(!zoneAfter.includes(cardId), `${label}×${zone}: その場所のそのカードが使われた`)
            if (zone !== "hand") {
                assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === other, `${label}×${zone}: 手札の別カードは残っている`)
            }
            const onField = [...s.players.p1.field.spirits, ...s.players.p1.field.ultimates, ...s.players.p1.field.nexuses, ...s.players.p1.field.grandwalkers].some((i) => i.cardId === cardId)
            assert(onField || s.players.p1.trashCards.includes(cardId), `${label}×${zone}: 使われたカードが場かトラッシュにある`)
        }
    }
}

console.log("=== 9. 裏向き手元から配置した創界神の《神託》も働く ===")
{
    const s = game("oracleFaceDown")
    assert(getCard(ORACLE_TARGET).type === "spirit" && getCard(ORACLE_TARGET).cost >= 3 && getCard(ORACLE_TARGET).family.includes("死竜"), "神託の対象カード")
    s.players.p1.deck = [ORACLE_TARGET, ORACLE_TARGET, ORACLE_TARGET, ...Array.from({ length: 27 }, () => VANILLA)]
    s.players.p1.tegamotoFaceDown = [SHIVA]
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0, fromTegamotoFaceDown: true })
    assert(err === null, `裏向き手元からシヴァを配置できる（${err}）`)
    const inst = s.players.p1.field.grandwalkers.find((n) => n.cardId === SHIVA)
    assert(inst !== undefined && inst.cores === 3, `配置時の《神託》で対象3枚ぶんコアが置かれる（実際 ${inst?.cores}）`)
    assert(s.players.p1.trashCards.filter((c) => c === ORACLE_TARGET).length === 3, "神託でデッキ上3枚がトラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part2292）")
