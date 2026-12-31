// smoke パート2364（【封印】した同じアタックで、封印中を条件にするアタック時の効果が出る。2026-12-31 ユーザー決定。CONFIRMED_RULES の「1つ解決するたびに集め直す」）
import { assert, createGame, createInstance, getCard, handleAction, putOnField, runTurnStart } from "./helpers"
import type { CardInstance, GameState } from "./helpers"

const ZEMURIAS = "P16-09A" // 無幻の神皇ゼムリアス（【封印】／封印時：アタック時、ボイドからコア1個を自身へ）
const GEIL = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（爪鳥・【封印】）
const YOKU = "SD47-CP01" // ヨク・アルバトロサ（創界神ネクサス・封印中【神域】Lv2：爪鳥がアタックしたとき、疲労状態の相手のスピリット1体をデッキの下へ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(ZEMURIAS).name === "無幻の神皇ゼムリアス", "ZEMURIAS")
assert(getCard(GEIL).name === "酉の十二神皇ゲイル・フェニックス" && getCard(GEIL).family.includes("爪鳥"), "GEIL は爪鳥")
assert(getCard(YOKU).name === "ヨク・アルバトロサ" && getCard(YOKU).nexusKind === "grandwalker", "YOKU は創界神ネクサス")

function game(seed: string, attacker: string): { s: GameState; me: CardInstance } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    const me = putOnField(s, "p1", attacker, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    return { s, me }
}

// 確認には seal のとおり答え、ほかは最初の候補を選ぶ
function attack(s: GameState, me: CardInstance, seal: boolean): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const p = s.pendingChoice
        const isSeal = p.prompt.includes("[ソウルコア]を自分のライフに置きますか")
        const err = handleAction(
            s,
            p.pid,
            isSeal && !seal
                ? { type: "resolveChoice", ...(p.options!.length > 1 ? { option: p.options![p.options!.length - 1]! } : {}) }
                : (p.options ?? []).length > 0
                  ? { type: "resolveChoice", option: p.options![0]! }
                  : { type: "resolveChoice", targetInstanceId: p.candidates[0]! },
        )
        assert(err === null, `選択に答えられる（${p.prompt}：${err ?? "成立"}）`)
    }
}
const sealed = (s: GameState): boolean => s.players.p1.soulCore?.zone === "life"

for (const seal of [true, false]) {
    console.log(`=== 1. 自身の封印中の効果：${seal ? "封印した同じアタックで出る" : "封印しなければ出ない"} ===`)
    const { s, me } = game(`self-${seal}`, ZEMURIAS)
    attack(s, me, seal)
    assert(sealed(s) === seal, seal ? "封印した" : "封印していない")
    // 封印で[ソウルコア]1個が離れて2個、出ればボイドから1個で3個
    assert(me.cores === 3, `コアは3個（${seal ? "3−1＋1" : "変わらない"}。実際=${me.cores}）`)
}

for (const seal of [true, false]) {
    console.log(`=== 2. 創界神ネクサスの封印中【神域】：${seal ? "封印した同じアタックで出る" : "封印しなければ出ない"} ===`)
    const { s, me } = game(`gw-${seal}`, GEIL)
    s.players.p1.field.grandwalkers.push(createInstance(YOKU, 1, 5))
    const opp = putOnField(s, "p2", VANILLA, 1)
    opp.isRested = true
    attack(s, me, seal)
    assert(sealed(s) === seal, seal ? "封印した" : "封印していない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId) === !seal, seal ? "疲労状態の相手のスピリットがデッキの下に戻った" : "相手のスピリットは戻らない")
}

console.log("すべてのチェックに合格しました 🎉（part2364）")
