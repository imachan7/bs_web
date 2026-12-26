// smoke パート1311（BS30 u04：F5 triggerSuppression の kinds/affectedSide/condition・F6 costMod の ownColorSpiritsAtLeast・F7 braveSummoned の有償版・simultaneous の同時疲労）
// 新しく足した部品だけを確かめる（既存の部品だけの節は書かない。#935）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    runTurnStart,
} from "./helpers"
import { effectiveCost } from "../../server/src/logic/RuleValidator"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const UBATAMAN = "BS30-015" // ウバタマン（015-1 青シンボル追加／015-2 両陣営の『このスピリットの召喚時』抑制）
const MAXIMUS = "BS30-020" // 獣殻人マキシムス（020-1 青スピリットがいれば手札からコスト3）
const ACTION = "BS30-X02" // 剣殻皇アクティオン（X02-1 剣刃ブレイヴ召喚で手札からコスト3／X02-2 同時疲労）
const KENBA_BRAVE = "SD28-010" // 翼刃グライド（剣刃・コスト2・合体条件：コスト3以上のアルティメット）
const BASE_SPIRIT = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, {...getCard(BASE_SPIRIT), cardId: id, cost,...extra})
    return id
}
const drawOnSummon = [{ id: "TEST-DRAW-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1}}]
// 『このスピリットの召喚時』に1枚ドローするスピリット
const DRAW_SPIRIT = vanilla("TEST-DRAW-SP", 1, { effects: drawOnSummon})
// 『このアルティメットの召喚時』に1枚ドローするアルティメット
const DRAW_ULT = vanilla("TEST-DRAW-ULT", 3, {
        type: "ultimate",
        levels: [{ level: 3, cores: 1, bp: 6000}],
        symbol: ["ultimate"],
        reduction: [],
        effects: [{ id: "TEST-DRAW-ULT-e1", kind: "triggered", trigger: "onSummon", levels: [3], optional: false, action: { type: "draw", count: 1}}],
})
// ＋『このスピリットの召喚時』ドロー（アタックステップ召喚用）
const DRAW_SOKU = vanilla("TEST-DRAW-SOKU", 1, {
        effects: [{ id: "TEST-DRAW-SOKU-e1", kind: "keyword", keyword: "soku", levels: [1]},...drawOnSummon],
})
// 青のスピリット（シンボルなし＝軽減と切り分ける）
const BLUE_SPIRIT = vanilla("TEST-BLUE-SP", 1, { colors: ["blue"], symbol: []})
// 緑シンボル持ちスピリット（軽減用）
const GREEN_SYMBOL = vanilla("TEST-GREEN-SYM", 1, { colors: ["green"], symbol: ["green"]})
// 青のアルティメット（020-1 では数えない）
const BLUE_ULT = vanilla("TEST-BLUE-ULT", 3, { type: "ultimate", colors: ["blue"], levels: [{ level: 3, cores: 1, bp: 6000}], symbol: ["ultimate"], reduction: []})
// 剣刃でないブレイヴ
CARD_DB.set("TEST-NONKEN-BRAVE", {...getCard(KENBA_BRAVE), cardId: "TEST-NONKEN-BRAVE", family: ["武装"], effects: []})
const NONKEN_BRAVE = "TEST-NONKEN-BRAVE"
// 合体先のアルティメット（コスト3）
const ULT_HOST = vanilla("TEST-ULT-HOST", 3, { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 6000}], symbol: ["ultimate"], reduction: []})

function fieldSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}
function fieldUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}
function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "green", p2: "blue"})
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

console.log("=== F5：015-2 お互いのメインステップで両陣営の『このスピリットの召喚時』が発揮されない ===")
{
    // 自分（ウバタマンの持ち主）のスピリット召喚時も止まる。青シンボルはウバタマン自身の追加で足りる（Q5212）
    const s = game("t1311-f5-own")
    fieldSpirit(s, "p1", UBATAMAN, 1)
    s.players.p1.hand = [DRAW_SPIRIT]
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "ドロー持ちスピリットを召喚する")
    assert(s.players.p1.hand.length === 0, "自分の『このスピリットの召喚時』も発揮されずドローしない")
}
{
    // 相手のメインステップでも、相手のスピリット召喚時が止まる
    const s = game("t1311-f5-opp")
    fieldSpirit(s, "p1", UBATAMAN, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [DRAW_SPIRIT]
    assert(act(s, "p2", { type: "summon", handIndex: 0}) === null, "相手がドロー持ちスピリットを召喚する")
    assert(s.players.p2.hand.length === 0, "相手の『このスピリットの召喚時』も発揮されずドローしない")
}
{
    // アルティメットの『このアルティメットの召喚時』はカテゴリが違うので止まらない
    const s = game("t1311-f5-ult")
    fieldSpirit(s, "p1", UBATAMAN, 1)
    s.players.p1.hand = [DRAW_ULT]
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "ドロー持ちアルティメットを召喚する")
    assert(s.players.p1.hand.length === 1, "アルティメットの召喚時は発揮されて1枚ドローする")
}
{
    // アタックステップの召喚（）は『お互いのメインステップ』の外なので止まらない
    const s = game("t1311-f5-attack")
    fieldSpirit(s, "p1", UBATAMAN, 1)
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.hand = [DRAW_SOKU]
    assert(act(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0}) === null, "アタックステップに神速で召喚する")
    assert(s.players.p1.hand.length === 1, "アタックステップの召喚時は発揮されて1枚ドローする")
}
{
    // ウバタマンがいなければ通常どおり発揮する
    const s = game("t1311-f5-none")
    s.players.p1.hand = [DRAW_SPIRIT]
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "ウバタマンなしで召喚する")
    assert(s.players.p1.hand.length === 1, "抑制が無ければドローする")
}

console.log("=== F6：020-1 自分の青のスピリットがいる間、手札のマキシムスはコスト3として扱う ===")
{
    const s = game("t1311-f6-works")
    fieldSpirit(s, "p1", BLUE_SPIRIT, 1)
    assert(effectiveCost(s, "p1", getCard(MAXIMUS)) === 3, "青のスピリットがいればコスト3")
    fieldSpirit(s, "p1", GREEN_SYMBOL, 1)
    assert(effectiveCost(s, "p1", getCard(MAXIMUS)) === 2, "コスト3として扱った後、軽減シンボルでさらに下がる")
    // 実際に召喚しても支払いは置き換え後の額（コスト2＋維持コア1）
    s.players.p1.hand = [MAXIMUS]
    const before = s.players.p1.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "マキシムスを召喚する")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MAXIMUS), "マキシムスが場に出た")
    assert(before - s.players.p1.reserve === 3, "支払いはコスト2＋維持コア1の3個")
}
{
    // ウバタマンの追加青シンボルだけでは青のスピリットではない（Q5213）。コスト8から緑軽減1で7
    const s = game("t1311-f6-ubataman")
    fieldSpirit(s, "p1", UBATAMAN, 1)
    assert(effectiveCost(s, "p1", getCard(MAXIMUS)) === 7, "青シンボル追加だけではコスト3にならない")
}
{
    // 青のアルティメットだけでは数えない
    const s = game("t1311-f6-ult")
    fieldUltimate(s, "p1", BLUE_ULT, 1)
    assert(effectiveCost(s, "p1", getCard(MAXIMUS)) === 8, "青のアルティメットだけではコスト3にならない")
}
{
    // 手札以外（トラッシュ）からは置き換えが効かない。青シンボル軽減1だけ効いて7
    const s = game("t1311-f6-trash")
    fieldSpirit(s, "p1", vanilla("TEST-BLUE-SYM", 1, { colors: ["blue"], symbol: ["blue"]}), 1)
    assert(effectiveCost(s, "p1", getCard(MAXIMUS), false, [], false, false) === 7, "トラッシュ出どころではコスト3にならない")
}

console.log("=== F7：X02-1 自分の剣刃ブレイヴが召喚されたとき、手札のアクティオンをコスト3として召喚できる ===")
{
    const s = game("t1311-f7-works")
    s.players.p1.hand = [KENBA_BRAVE, ACTION]
    const before = s.players.p1.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "剣刃ブレイヴを召喚する")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ACTION), "アクティオンがコスト3として召喚された")
    assert(!s.players.p1.hand.includes(ACTION), "アクティオンは手札に残らない")
    // ブレイヴ（コスト2＋維持1）＋アクティオン（コスト3＋維持1）＝7
    assert(before - s.players.p1.reserve === 7, "支払いはブレイヴ3個＋アクティオン4個")
}
{
    // 軽減シンボルはコスト3からさらに効く（Q5251）
    const s = game("t1311-f7-reduction")
    fieldSpirit(s, "p1", GREEN_SYMBOL, 1)
    s.players.p1.hand = [KENBA_BRAVE, ACTION]
    const before = s.players.p1.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "緑シンボルがある場で剣刃ブレイヴを召喚する")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ACTION), "アクティオンが召喚された")
    assert(before - s.players.p1.reserve === 6, "アクティオンはコスト2＋維持1で支払う")
}
{
    // ダイレクトブレイヴ（合体した状態での召喚）でも誘発する
    const s = game("t1311-f7-direct")
    const host = fieldUltimate(s, "p1", ULT_HOST, 1)
    s.players.p1.hand = [KENBA_BRAVE, ACTION]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId}) === null, "剣刃ブレイヴをダイレクトブレイヴで召喚する")
    assert(s.players.p1.field.combinedBraves.some((x) => x.cardId === KENBA_BRAVE), "ブレイヴが合体した状態で場に出た")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ACTION), "ダイレクトブレイヴでもアクティオンが召喚された")
}
{
    // 相手のアタックステップでも、自分の剣刃ブレイヴが召喚されれば出せる（Q5250）
    const s = game("t1311-f7-opp-attack")
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.hand = [KENBA_BRAVE, ACTION]
    assert(act(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0}) === null, "相手のアタックステップに神速で剣刃ブレイヴを召喚する")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ACTION), "相手のアタックステップでもアクティオンが召喚された")
}
{
    // 剣刃でないブレイヴでは誘発しない
    const s = game("t1311-f7-nonken")
    s.players.p1.hand = [NONKEN_BRAVE, ACTION]
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "剣刃でないブレイヴを召喚する")
    assert(s.players.p1.hand.includes(ACTION), "剣刃でなければアクティオンは手札に残る")
}
{
    // 相手のブレイヴ召喚では誘発しない
    const s = game("t1311-f7-opp-brave")
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.hand = [ACTION]
    s.players.p2.hand = [KENBA_BRAVE]
    assert(act(s, "p2", { type: "summon", handIndex: 0}) === null, "相手が剣刃ブレイヴを召喚する")
    assert(s.players.p1.hand.includes(ACTION), "相手のブレイヴではアクティオンは手札に残る")
}
{
    // コアが足りなければ召喚できない（確認も出ない）
    const s = game("t1311-f7-poor")
    s.players.p1.reserve = 3 // ブレイヴのコスト2＋維持1で尽きる
    s.players.p1.hand = [KENBA_BRAVE, ACTION]
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "剣刃ブレイヴを召喚する（アクティオン分が足りない）")
    assert(s.players.p1.hand.includes(ACTION), "コア不足ではアクティオンは手札に残る")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}
{
    // 実対戦では確認が出て、断れば何も起きない
    const s = game("t1311-f7-decline")
    s.interactiveTargets = true
    s.players.p1.hand = [KENBA_BRAVE, ACTION]
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "剣刃ブレイヴを召喚する")
    assert(s.pendingChoice?.handFreeSummon?.cardId === ACTION, "アクティオンの召喚確認が出る")
    const pay = s.pendingChoice?.handFreeSummon?.pay
    assert(typeof pay === "object" && pay !== null && "as" in pay && pay.as === 3, "確認はコスト3として召喚する内容")
    assert(act(s, "p1", { type: "resolveChoice"}) === null, "召喚を断る")
    assert(s.players.p1.hand.includes(ACTION), "断ればアクティオンは手札に残る")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}

console.log("=== X02-2：相手のスピリット1体とアルティメット1体を同時に疲労させる ===")
{
    // 対話：両方選んでから疲労する（1つ目を選んだ時点ではまだ疲労していない）
    const s = game("t1311-x02-sim")
    s.interactiveTargets = true
    s.players.p1.hand = [ACTION]
    const spiritA = fieldSpirit(s, "p2", BASE_SPIRIT, 1)
    const spiritB = fieldSpirit(s, "p2", BASE_SPIRIT, 1)
    const ultA = fieldUltimate(s, "p2", ULT_HOST, 1)
    const ultB = fieldUltimate(s, "p2", ULT_HOST, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "アクティオンを召喚する")
    const pc = s.pendingChoice
    assert(pc!== null && pc.kind === "target" && pc.pid === "p1", "スピリットを選ぶ選択待ちが立つ")
    assert(pc!.candidates.length === 2, "スピリットの候補は2体")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: spiritA.instanceId}) === null, "スピリットを選ぶ")
    const pc2 = s.pendingChoice
    assert(pc2!== null && pc2.kind === "target" && pc2.pid === "p1", "アルティメットを選ぶ選択待ちが立つ")
    assert(pc2!.candidates.length === 2, "アルティメットの候補は2体")
    assert(!spiritA.isRested, "2つ目を選ぶ間も、選んだスピリットはまだ疲労していない")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: ultA.instanceId}) === null, "アルティメットを選ぶ")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(spiritA.isRested && ultA.isRested, "選んだスピリットとアルティメットが疲労した")
    assert(!spiritB.isRested &&!ultB.isRested, "選ばなかった方は疲労しない")
}
{
    // 非対話：両方疲労する／片方しかいなければいる方だけ
    const s = game("t1311-x02-auto")
    s.players.p1.hand = [ACTION]
    const spirit = fieldSpirit(s, "p2", BASE_SPIRIT, 1)
    const ult = fieldUltimate(s, "p2", ULT_HOST, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0}) === null, "アクティオンを召喚する")
    assert(spirit.isRested && ult.isRested, "スピリットとアルティメットの両方が疲労した")

    const s2 = game("t1311-x02-ult-only")
    s2.players.p1.hand = [ACTION]
    const ult2 = fieldUltimate(s2, "p2", ULT_HOST, 1)
    assert(act(s2, "p1", { type: "summon", handIndex: 0}) === null, "アルティメットしかいない場で召喚する")
    assert(ult2.isRested, "アルティメットだけでも疲労させる")
}

console.log("すべてのチェックに合格しました 🎉（part1311）")
