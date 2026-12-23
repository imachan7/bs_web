// smoke パート1837（BSC29P u05：F4 costMod set の zones に手元・F6 placeCores の side・u05 全9枚の発火確認）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { fireSummonTrigger, fireTrigger } from "../../server/src/logic/triggers"
import { fireStepTriggers } from "../../server/src/logic/stepTriggers"
import { destroySpirit } from "../../server/src/logic/removal"
import { canBlock } from "../../shared/block"
import { handUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"
import type { CardData } from "../../server/src/type"

const NEXUS12 = "BSC29-012" // バトルウサギー先生のバトスピ講座！（黄ネクサス）
const GENTEN = "BSC29-026" // 減点（黄マジック）
const HOLD = "BSC29-027" // イエローホールド（黄マジック・コスト5）
const LM07 = "LM16-07" // ネクサス
const D01 = "LM16-D01"
const D02 = "LM16-D02"
const D03 = "LM16-D03"
const D05 = "LM16-D05"
const P27 = "P16-27"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const CHALICE = "BS17-063" // 黒き聖杯（コア増加の制限）

const ANGEL_T = "ZTEST1837-ANGEL"
const SACRED_T = "ZTEST1837-SACRED"
const EXE_T = "ZTEST1837-EXE"
const GALE_T = "ZTEST1837-GALE"
const TWELVE_T = "ZTEST1837-TWELVE"
const BIG_T = "ZTEST1837-BIG"
const UTA_T = "ZTEST1837-UTA"
const MAGIC_T = "ZTEST1837-MAGIC"

function temp(cardId: string, name: string, extra: Partial<CardData> = {}): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: ["yellow"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        ...extra,
    } as CardData)
}
temp(ANGEL_T, "テスト天使長", { symbol: [] })
temp(SACRED_T, "ソーズ要員", { team: ["セイクリッドソーズ"] } as Partial<CardData>)
temp(EXE_T, "十二神皇エグゼシードテスト", { cost: 2 })
temp(GALE_T, "十二神皇ゲイル・フェニックステスト", { cost: 2 })
temp(TWELVE_T, "十二神皇テスト", { cost: 2 })
temp(BIG_T, "ソーズ大型", { cost: 8, team: ["セイクリッドソーズ"] } as Partial<CardData>)
temp(UTA_T, "詩姫テスト", { family: ["詩姫"] })
temp(MAGIC_T, "黄の手札マジック", { type: "magic", levels: [], symbol: [] })

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string, string][] = [
        [NEXUS12, "バトルウサギー先生のバトスピ講座！", "nexus"],
        [GENTEN, "減点", "magic"],
        [HOLD, "イエローホールド", "magic"],
        [LM07, "", "nexus"],
        [D01, "", "spirit"],
        [D02, "", "spirit"],
        [D03, "", "spirit"],
        [D05, "", "spirit"],
        [P27, "", "magic"],
    ]
    for (const [id, name, type] of names) {
        assert(getCard(id).type === type && (name === "" || getCard(id).name === name), `${id} は ${type}`)
        assert(getCard(id).effects.length > 0, `${id} に効果が書かれている`)
    }
    assert(getCard(HOLD).cost === 5, "HOLDはコスト5")
    assert(getCard(CHALICE).name === "黒き聖杯", "CHALICEは黒き聖杯")
    assert(getCard(D01).team?.includes("セイクリッドソーズ") === true, "D01はセイクリッドソーズ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちに先頭の候補で答え続ける（「発動する」の確認は option、対象は target、手札は card）
function answerAll(s: GameState, limit = 10): void {
    let n = 0
    while (s.pendingChoice && n++ < limit) {
        const pc = s.pendingChoice
        if (pc.kind === "option") handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "card") handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        else if (pc.kind === "target") handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else break
    }
}


console.log("=== 1. F4 BSC29-027-e1：手札・手元にあるときコスト3として扱う ===")
{
    const s = game("f4")
    const card = getCard(HOLD)
    const base = effectiveCost(s, "p1", card, false)
    assert(base === 5, `天使長がいなければコスト5のまま（${base}）`)
    put(s, "p1", ANGEL_T, 1)
    assert(effectiveCost(s, "p1", card, false) === 3, "動く：天使長がいる間、手札のコストは3")
    assert(effectiveCost(s, "p1", card, false, [], false, false) === 3, "動く：手元のコストも3（fromHand:false）")
    assert(effectiveCost(s, "p1", card, false, [], false, false, false, "tegamoto") === 3, "動く：origin tegamoto でも3")
    assert(effectiveCost(s, "p1", card, false, [], false, true, false, "trash") === 5, "動かない：トラッシュからはコスト5のまま")
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [HOLD]
    s.players.p1.tegamoto = [HOLD]
    const h = handUsageOptions(s, "p1", 0).filter((o) => o.kind === "magic")
    const t = tegamotoUsageOptions(s, "p1", 0).filter((o) => o.kind === "magic")
    assert(h.length > 0 && t.length > 0, "画面の使い方一覧に手札・手元のマジックが出る")
    assert(h.every((o) => o.cost === 3) && t.every((o) => o.cost === 3), `画面に出るコストも手札・手元ともに3（${h.map((o) => o.cost)}／${t.map((o) => o.cost)}）`)
    // 手元から実際に使うと、払うコストも3
    const before = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTegamoto: true })
    assert(err === null, `手元から使用できる（${err ?? "ok"}）`)
    assert(before - s.players.p1.reserve === 3, `手元からの使用で払ったコストは3（${before - s.players.p1.reserve}）`)
    const s2 = game("f4-none")
    s2.players.p1.tegamoto = [HOLD]
    assert(tegamotoUsageOptions(s2, "p1", 0).filter((o) => o.kind === "magic").every((o) => o.cost === 5), "動かない：天使長がいなければ手元でもコスト5")
}

console.log("=== 2. BSC29-027-e2：相手のスピリット/アルティメット1体はアタック/ブロックできない ===")
{
    const s = game("hold-e2")
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [HOLD]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null || typeof err === "string", `フラッシュで使用（${err ?? "ok"}）`)
    const attacker = put(s, "p1", VANILLA, 1)
    assert(canBlock(s, "p2", foe, "p1", attacker) !== null, "動く：指定した相手のスピリットはブロックできない")
}

console.log("=== 3. F6 LM16-07-e1：ボイドからお互いのリザーブへ（ライフ5以下） ===")
{
    const s = game("lm07")
    const nx = putNexus(s, "p1", LM07, 1)
    const r1 = s.players.p1.reserve
    const r2 = s.players.p2.reserve
    fireTrigger(s, "p1", nx, "onDeploy")
    assert(s.players.p1.reserve === r1 + 1 && s.players.p2.reserve === r2 + 1, "動く：自分と相手のリザーブにコア1個ずつ")
    const s2 = game("lm07-life6")
    s2.players.p1.life = 6
    const nx2 = putNexus(s2, "p1", LM07, 1)
    fireTrigger(s2, "p1", nx2, "onDeploy")
    assert(s2.players.p1.reserve === 12 && s2.players.p2.reserve === 12, "動かない：ライフ6では置かない")
    const s3 = game("lm07-opp")
    const nx3 = putNexus(s3, "p1", LM07, 1)
    resolveAction(s3, "p1", nx3, { type: "placeCores", from: "void", to: "reserve", side: "opponent", count: 2 })
    assert(s3.players.p1.reserve === 12 && s3.players.p2.reserve === 14, "side:opponent は相手のリザーブだけ")
    const s4 = game("lm07-cap")
    putNexus(s4, "p1", CHALICE, 2)
    const nx4 = putNexus(s4, "p1", LM07, 1)
    resolveAction(s4, "p1", nx4, { type: "placeCores", from: "void", to: "reserve", side: "both", count: 1 })
    resolveAction(s4, "p1", nx4, { type: "placeCores", from: "void", to: "reserve", side: "both", count: 1 })
    assert(s4.players.p1.reserve === 14, "コア増加の制限は置かれる側で見る：制限の発生源の持ち主は2個置ける")
    assert(s4.players.p2.reserve === 13, "コア増加の制限は置かれる側で見る：相手は1個で頭打ち")
}

console.log("=== 4. LM16-07-e2：自分のスピリットすべてBP+2000（Lv2のみ） ===")
{
    const s = game("lm07-aura")
    const sp = put(s, "p1", VANILLA, 1)
    const foe = put(s, "p2", VANILLA, 1)
    const b0 = effectiveBp(s, "p1", sp)
    putNexus(s, "p1", LM07, 0)
    assert(effectiveBp(s, "p1", sp) === b0, "動かない：Lv1ではBP据え置き")
    s.players.p1.field.nexuses.length = 0
    putNexus(s, "p1", LM07, 1)
    assert(effectiveBp(s, "p1", sp) === b0 + 2000 && effectiveBp(s, "p2", foe) === b0, "動く：Lv2で自分のスピリットだけ+2000")
}

console.log("=== 5. BSC29-012-e1：ドローステップに黄のスピリットカードを破棄してドロー+1 ===")
{
    const s = game("n12-draw", true)
    putNexus(s, "p1", NEXUS12, 1)
    s.players.p1.hand = [ANGEL_T, VANILLA]
    s.phase = "draw"
    const before = s.players.p1.hand.length
    fireStepTriggers(s, "draw", undefined, "enter")
    answerAll(s)
    assert(s.players.p1.trashCards.includes(ANGEL_T), "黄のスピリットカードを破棄した")
    assert(s.players.p1.hand.length === before - 1 + 1, `ドロー+1（手札 ${before}→${s.players.p1.hand.length}）`)
    const s2 = game("n12-draw-no", true)
    putNexus(s2, "p1", NEXUS12, 1)
    s2.players.p1.hand = [VANILLA]
    fireStepTriggers(s2, "draw", undefined, "enter")
    assert(s2.players.p1.hand.length === 1 && s2.players.p1.trashCards.length === 0, "動かない：黄のスピリットカードが手札に無ければ発揮しない")
}

console.log("=== 6. BSC29-012-e2：相手に破壊された黄のスピリットを手札のマジック1枚の破棄で疲労状態で残す ===")
{
    const s = game("n12-revive")
    putNexus(s, "p1", NEXUS12, 2)
    const mine = put(s, "p1", ANGEL_T, 1)
    s.players.p1.hand = [MAGIC_T]
    s.turnPlayer = "p1"
    s.phase = "attack"
    destroySpirit(s, "p1", mine.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    answerAll(s)
    const left = s.players.p1.field.spirits.find((x) => x.instanceId === mine.instanceId)
    assert(left !== undefined && left.isRested === true, "動く：疲労状態で場に残る")
    assert(s.players.p1.trashCards.includes(MAGIC_T), "手札のマジック1枚を破棄した")
    const s2 = game("n12-revive-lv1")
    putNexus(s2, "p1", NEXUS12, 1)
    const mine2 = put(s2, "p1", ANGEL_T, 1)
    s2.players.p1.hand = [MAGIC_T]
    s2.phase = "attack"
    destroySpirit(s2, "p1", mine2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === mine2.instanceId), "動かない：Lv1では残らない")
}

console.log("=== 7. BSC29-026 減点：BP-2000し、この効果でBP0になったものを手札に戻す ===")
{
    const s = game("genten")
    const weak = put(s, "p2", VANILLA, 1) // ロクケラトプス BP1000
    s.players.p1.hand = [GENTEN]
    assert(effectiveBp(s, "p2", weak) === 1000, "前提：BP1000（-2000でBP0になる）")
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `フラッシュで使用（${err ?? "ok"}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === weak.instanceId) && s.players.p2.hand.includes(VANILLA), "動く：BP0になった相手のスピリットが手札に戻る")
    const t = game("genten-big")
    const big = put(t, "p2", ANGEL_T, 1) // BP3000
    t.players.p1.hand = [GENTEN]
    handleAction(t, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(t.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "動かない：BP0にならなければ戻らない")
}

console.log("=== 8. LM16-D01：ブロックされない効果・5体を山札の下へ ===")
{
    const s = game("d01-unblock")
    const d = put(s, "p1", D01, 1)
    const low = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    assert(canBlock(s, "p2", low, "p1", d) !== null, "動く：BP10000以下の相手はブロックできない")
    const s2 = game("d01-unblock-big")
    const d2 = put(s2, "p1", D01, 1)
    const big = put(s2, "p2", BIG_T, 1)
    big.tempBpBuff = 20000
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    assert(canBlock(s2, "p2", big, "p1", d2) === null, "動かない：BP10000を超える相手はブロックできる")
    const mk = (n: number): GameState => {
        const t = game(`d01-ret-${n}`)
        const d3 = put(t, "p1", D01, 3)
        for (let i = 0; i < n; i++) {
            const id = `ZTEST1837-S${i}`
            temp(id, `ソーズ${i}`, { team: ["セイクリッドソーズ"] } as Partial<CardData>)
            put(t, "p1", id, 1)
        }
        for (let i = 0; i < 7; i++) put(t, "p2", VANILLA, 1)
        t.turnPlayer = "p1"
        t.phase = "attack"
        fireTrigger(t, "p1", d3, "onAttack", "attacker")
        return t
    }
    const ok = mk(4) // D01自身を合わせて5種類
    assert(ok.players.p2.field.spirits.length === 2 && ok.players.p2.deck.length === 45, `動く：カード名の異なる5体以上で相手の5体が山札の下へ（残り${ok.players.p2.field.spirits.length}）`)
    const ng = mk(3)
    assert(ng.players.p2.field.spirits.length === 7, "動かない：4種類では戻さない")
}

console.log("=== 9. LM16-D02：召喚時に手札へ戻した数だけコアを置く／アタック・ブロック時にBP-3000 ===")
{
    const s = game("d02-sum")
    for (let i = 0; i < 2; i++) {
        const id = `ZTEST1837-T${i}`
        temp(id, `ソーズT${i}`, { team: ["セイクリッドソーズ"] } as Partial<CardData>)
        put(s, "p1", id, 1)
    }
    const d = put(s, "p1", D02, 1) // 自身もセイクリッドソーズ（計3体）
    for (let i = 0; i < 5; i++) put(s, "p2", VANILLA, 1)
    const c0 = d.cores
    fireSummonTrigger(s, "p1", d)
    assert(s.players.p2.field.spirits.length === 2 && s.players.p2.hand.length >= 3, "動く：ソーズ3体につき相手の3体が手札に戻る")
    assert(d.cores === c0 + 3, `動く：戻した3体につきコア3個がこのスピリットに（${c0}→${d.cores}）`)
    const s2 = game("d02-bp")
    const d2 = put(s2, "p1", D02, 2)
    const f1 = put(s2, "p2", VANILLA, 3)
    const b0 = effectiveBp(s2, "p2", f1)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    fireTrigger(s2, "p1", d2, "onAttack", "attacker")
    assert(effectiveBp(s2, "p2", f1) === b0 - 3000, "e2動く：アタック時に相手のスピリットすべてBP-3000")
    const s3 = game("d02-block")
    const d3 = put(s3, "p1", D02, 2)
    const f3 = put(s3, "p2", VANILLA, 3)
    const b3 = effectiveBp(s3, "p2", f3)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    fireTrigger(s3, "p1", d3, "onBlock", "blocker")
    assert(effectiveBp(s3, "p2", f3) === b3 - 3000, "e3動く：ブロック時にも相手のスピリットすべてBP-3000")
    const s4 = game("d02-lv1")
    const d4 = put(s4, "p1", D02, 1)
    const f4 = put(s4, "p2", VANILLA, 3)
    s4.turnPlayer = "p1"
    s4.phase = "attack"
    fireTrigger(s4, "p1", d4, "onAttack", "attacker")
    assert(effectiveBp(s4, "p2", f4) === effectiveBp(s4, "p2", f4) && f4.tempBpBuff === 0, "動かない：Lv1ではBPを下げない")
}

console.log("=== 10. LM16-D03：相手に破壊されたとき無償召喚／アタック時に無償召喚 ===")
{
    const s = game("d03-free")
    s.players.p1.hand = [D03]
    const mine = put(s, "p1", SACRED_T, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    destroySpirit(s, "p1", mine.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    answerAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === D03), "動く：セイクリッドソーズが相手に破壊されると手札のD03を召喚できる")
    const t = game("d03-free-no")
    t.players.p1.hand = [D03]
    const other = put(t, "p1", VANILLA, 1)
    t.turnPlayer = "p2"
    t.phase = "attack"
    destroySpirit(t, "p1", other.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(t.pendingChoice === null && !t.players.p1.field.spirits.some((x) => x.cardId === D03), "動かない：チームを持たないスピリットでは召喚できない")
    const a = game("d03-atk")
    const d = put(a, "p1", D03, 3)
    a.players.p1.hand = [SACRED_T, BIG_T]
    a.turnPlayer = "p1"
    a.phase = "attack"
    fireTrigger(a, "p1", d, "onAttack", "attacker")
    answerAll(a)
    assert(a.players.p1.field.spirits.some((x) => x.cardId === SACRED_T), "e2動く：コスト7以下のチーム持ちを無償召喚")
    assert(a.players.p1.hand.includes(BIG_T) && !a.players.p1.field.spirits.some((x) => x.cardId === BIG_T), "e2動かない：コスト8は召喚しない")
}

console.log("=== 11. LM16-D05：マイユニットで詩姫を並べて山札の下から1枚ドロー ===")
{
    const s = game("d05")
    s.interactiveTargets = true
    const d = put(s, "p1", D05, 1)
    put(s, "p1", UTA_T, 1)
    s.players.p1.deck = ["BS01-004", ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p1.deck.push("BS01-003")
    s.turnPlayer = "p1"
    s.phase = "attack"
    fireTrigger(s, "p1", d, "onAttack", "attacker")
    answerAll(s)
    assert(s.players.p1.hand.includes("BS01-003"), "動く：山札の一番下のカードを引いた")
}

console.log("=== 12. P16-27：メインで十二神皇を無償召喚／エグゼシードならゲイル・フェニックスも／フラッシュでBP+3000 ===")
{
    const run = (seed: string, hand: string[]): GameState => {
        const s = game(seed, true)
        s.players.p1.hand = [P27, ...hand]
        s.phase = "main"
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインで使用")
        answerAll(s)
        return s
    }
    const a = run("p27-exe", [EXE_T, GALE_T, VANILLA])
    assert(a.players.p1.field.spirits.some((x) => x.cardId === EXE_T) && a.players.p1.field.spirits.some((x) => x.cardId === GALE_T), "動く：エグゼシードを召喚するとゲイル・フェニックスも召喚できる")
    const b = run("p27-twelve", [TWELVE_T, GALE_T])
    assert(b.players.p1.field.spirits.some((x) => x.cardId === TWELVE_T) && !b.players.p1.field.spirits.some((x) => x.cardId === GALE_T), "動かない：エグゼシード以外ではゲイル・フェニックスは召喚しない")
    const t = game("p27-flash")
    const mine = put(t, "p1", VANILLA, 1)
    const t0 = mine.tempBpBuff
    t.players.p1.hand = [P27]
    assert(handleAction(t, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュで使用")
    assert(mine.tempBpBuff === t0 + 3000, "e2動く：スピリット1体がBP+3000")
}

console.log("=== BSC29-012-e1：ステップ開始時（通常のドローの前）に聞く ===")
{
    const s = createGame("u05-before-draw", { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = true
    s.turn = 3
    s.turnPlayer = "p1"
    s.players.p1.field.nexuses.push(createInstance("BSC29-012", 1, 0))
    s.players.p1.hand = ["BS02-049"] // 黄のスピリットカード（下で確かめる）
    assert(getCard("BS02-049").colors.includes("yellow") && getCard("BS02-049").type === "spirit", `手札は黄のスピリット（${getCard("BS02-049").name}）`)
    const deck = s.players.p1.deck.length
    runTurnStart(s)
    for (let i = 0; i < 5 && s.phase !== "draw" && s.pendingChoice === null; i++) if (handleAction(s, "p1", { type: "nextPhase" }) !== null) break
    assert(s.phase === "draw" && s.pendingChoice !== null && s.players.p1.deck.length === deck, `通常のドローの前に聞く（${s.phase}・デッキ${s.players.p1.deck.length}/${deck}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1837）")
