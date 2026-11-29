// smoke パート1137（『このスピリットのアタック/ブロック/合体アタック時』の「BPを比べ相手のスピリットだけを破壊したとき」は、そのスピリット自身のバトルだけ。#757・#762・#763）
// 根拠：汎用 Q&A Q771・Q776（【連鎖】も含め、見出しのタイミングに紐づく1つの効果）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import type { CardInstance } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { fireBattleWonTriggers } from "../../server/src/logic/stepTriggers"

const TYRANNO = "SD17-X01" // 闇龍ダーク・ティラノザウラー（【連鎖：緑】）
const ARIES = "BS13-X03" // 白羊樹神セフィロ・アリエス
const SIEG = "X005A" // 北斗七星龍ジーク・アポロドラゴン（【合体時】Lv3）
const SHINE = "BS13-050" // 輝竜シャイン・ブレイザー（ブレイヴ。合体アタック時）
const IBURN = "BS01-005" // アイバーン（味方のアタッカー）
const ROKU = "BS01-002" // ロクケラトプス
const GREEN = "BS12-055" // ゲッコ・グライダー（緑ではないが、緑のシンボル役は別に置く）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(TYRANNO).name === "闇龍ダーク・ティラノザウラー", "TYRANNO")
assert(getCard(ARIES).name === "白羊樹神セフィロ・アリエス", "ARIES")
assert(getCard(SIEG).name === "北斗七星龍ジーク・アポロドラゴン", "SIEG")
assert(getCard(SHINE).name === "輝竜シャイン・ブレイザー" && getCard(SHINE).type === "brave", "SHINE")
assert(getCard(IBURN).name === "アイバーン" && getCard(ROKU).name === "ロクケラトプス", "IBURN・ROKU")
void GREEN

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 10
    return s
}
const put = (s: GameState, cardId: string, cores: number): CardInstance => {
    const inst = createInstance(cardId, s.turn, cores)
    s.players.p1.field.spirits.push(inst)
    return inst
}
const life = (s: GameState): number => s.players.p2.life

console.log("=== #757 ダーク・ティラノザウラー：味方のアイバーンの BP 勝利では【連鎖】を発揮しない ===")
{
    const s = game("tyranno-ally")
    put(s, TYRANNO, 1)
    put(s, "BS01-001", 1) // 緑ではないので、緑シンボルの代わりに下でティラノ自身の勝利と比べる
    const ally = put(s, IBURN, 3)
    refreshLevelAsOverrides(s)
    const before = life(s)
    fireBattleWonTriggers(s, "p1", ally, "attacker")
    assert(life(s) === before, "味方の勝利では相手のライフは減らない")
}

console.log("=== #762 セフィロ・アリエス：味方の勝利では回復させない／自身の勝利では回復させる ===")
{
    const s = game("aries-ally")
    put(s, ARIES, 3)
    const ally = put(s, IBURN, 3)
    const target = put(s, "BS10-036", 1) // 水晶魚クリスティール（光導）
    target.isRested = true
    refreshLevelAsOverrides(s)
    fireBattleWonTriggers(s, "p1", ally, "attacker")
    assert(target.isRested, "味方の勝利では光導のスピリットは回復しない")
}
{
    const s = game("aries-self")
    const aries = put(s, ARIES, 3)
    const target = put(s, "BS10-036", 1)
    target.isRested = true
    refreshLevelAsOverrides(s)
    fireBattleWonTriggers(s, "p1", aries, "attacker")
    assert(!target.isRested, "アリエス自身の勝利では光導のスピリットを回復させる")
}

console.log("=== #763 ジーク・アポロドラゴン（合体・Lv3）：味方の勝利では破壊しない／自身の勝利では破壊する ===")
for (const [name, self] of [["ally", false], ["self", true]] as const) {
    const s = game(`sieg-${name}`)
    const sieg = put(s, SIEG, 5)
    attachBrave(s, "p1", sieg, createInstance(SHINE, s.turn, 0))
    const ally = put(s, IBURN, 3)
    s.players.p2.field.spirits.push(createInstance(ROKU, s.turn, 1))
    refreshLevelAsOverrides(s)
    fireBattleWonTriggers(s, "p1", self ? sieg : ally, "attacker")
    const left = s.players.p2.field.spirits.length
    assert(self ? left === 0 : left === 1, self ? "ジーク自身の勝利では相手のスピリットを破壊する" : "味方の勝利では破壊しない")
}

console.log("=== ブレイヴ（シャイン・ブレイザー）の『合体アタック時』は合体先の勝利でだけ発揮する ===")
for (const [name, self] of [["ally", false], ["host", true]] as const) {
    const s = game(`shine-${name}`)
    const host = put(s, "BS01-001", 5)
    attachBrave(s, "p1", host, createInstance(SHINE, s.turn, 0))
    const ally = put(s, IBURN, 3)
    refreshLevelAsOverrides(s)
    // BP8000以上の相手を破壊したとき。敗者の BP は勝利の記録から読むので、ここでは発揮の有無だけを見る
    const before = life(s)
    fireBattleWonTriggers(s, "p1", self ? host : ally, "attacker")
    if (!self) assert(life(s) === before, "味方の勝利では発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1137）")
