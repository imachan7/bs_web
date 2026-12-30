// smoke パート2284（BS51 の5枚と部品4つ：BS51-077・084・X02・RV009・XX02）
// 部品：神話ブレイヴの「ターンに1回」を合体先の創界神ネクサスで数える（Q20715）／levelAs の創界神条件／
// opponentNexusSymbolsZero の色絞り込み／界放ラベル。期待値は効果文から書いた。
import { act, assert, createGame, createInstance, currentLevel, fireStepTriggers, fireSummonTrigger, fireTrigger, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { hasFullEffectImmunity } from "../../shared/rules/resistance"
import { activatableAbilities } from "../../shared/rules/activation"
import type { GameState, PlayerId } from "./helpers"

const BRAVE077 = "BS51-077" // 天御剣・暁紅（神話ブレイヴ・赤）
const NEX084 = "BS51-084" // アマテラスの太陽神殿（赤白の創界神ではないネクサス）
const X02 = "BS51-X02" // 冥府神王カヴァリエーレ・バッカス（紫・化神）
const BRAVE_RV009 = "BS51-RV009" // 深淵の巨剣アビス・アポカリプス（神話ブレイヴ・青）
const XX02 = "BS51-XX02" // 創世神龍ユナイト・ロロ・ドラゴン（6色・化神）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫）
const GW_PURPLE2 = "BS46-X10" // 創界神ヘラ（紫）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色）
const GW_BLUE = "BS45-X09" // 創界神セト（青1色）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白1色）
const GW_ALEX = "BS45-XX02" // 創界神アレックス（名前に「アレックス」）
const WHITE_BRAVE = "BS10-070" // 鎧馬アルファズル（白のブレイヴ）
const SHUKUN = "BS31-X01" // 戦国龍ソウルドラゴン（系統：主君）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const BIG = "BS03-009" // 火吹きメルト（赤・コスト5・効果なし・Lv1のBP4000）
const BUSHU = "BS35-006" // 魂騎竜セイガ（武竜・効果なし）
const BLUE_MAGIC = "BS04-110" // レッドウォール（青・コスト2・フラッシュ）
const RED_MAGIC = "BS07-067" // メテオフォール（赤・コスト2・フラッシュ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BRAVE077).name === "天御剣・暁紅" && getCard(BRAVE077).braveKind === "saga", "077は神話ブレイヴ")
    assert(getCard(NEX084).name === "アマテラスの太陽神殿" && getCard(NEX084).colors.length === 2, "084は赤白の創界神ネクサスでない2色ネクサス")
    assert(getCard(X02).name === "冥府神王カヴァリエーレ・バッカス" && getCard(X02).family.includes("化神"), "X02は化神")
    assert(getCard(BRAVE_RV009).braveKind === "saga" && getCard(BRAVE_RV009).colors[0] === "blue", "RV009は青の神話ブレイヴ")
    assert(getCard(XX02).colors.length === 6 && getCard(XX02).family.includes("化神"), "XX02は6色の化神")
    assert(getCard(GW_PURPLE).colors[0] === "purple" && getCard(GW_PURPLE).nexusKind === "grandwalker", "GW_PURPLEは紫の創界神")
    assert(getCard(GW_RED).colors[0] === "red" && getCard(GW_BLUE).colors[0] === "blue" && getCard(GW_WHITE).colors[0] === "white", "赤・青・白1色の創界神")
    assert(getCard(GW_ALEX).name === "創界神アレックス" && getCard(WHITE_BRAVE).colors[0] === "white", "アレックス・白のブレイヴ")
    assert(getCard(SHUKUN).family.includes("主君") && getCard(BUSHU).family.includes("武竜"), "主君・武竜の系統")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 合体（スピリット・創界神ネクサスとも、合体先の braveRefs と combinedBraves を両方書く。part2023 と同じ形）
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, cardId: string) {
    const br = createInstance(cardId, s.turn, 0)
    br.braveCombined = true
    s.players[pid].field.combinedBraves.push(br)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return br
}

// 攻撃を1回通して、フラッシュで効果を使えるようにする（p1 がアタックし、p2 がパス）
function attackFlash(s: GameState) {
    s.phase = "attack"
    s.turnPlayer = "p1"
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "前提：p1がアタックできる")
    assert(act(s, "p2", { type: "pass" }) === null, "前提：p2がパスしてフラッシュになる")
}

// [ソウルコア]を合体スピリットの上に載せる（fireAll.ts と同じ写し）
function soul(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>) {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1. 077-2：同じ創界神ネクサスに合体した同名の077は、ターンに1回しか【神技】を使えない（Q20715） ===")
{
    const s = game("077-once")
    const host = putGw(s, "p1", GW_PURPLE, 6)
    const b1 = combine(s, "p1", host, BRAVE077)
    const b2 = combine(s, "p1", host, BRAVE077)
    s.players.p1.trashCards.push(SHUKUN, SHUKUN)
    attackFlash(s)
    const before = s.players.p1.hand.length
    assert(activatableAbilities(s, "p1", host).some((a) => a.effectId === "BS51-077-e2" && a.instanceId === b2.instanceId), "前提：使う前は一覧に出る")
    assert(act(s, "p1", { type: "activateAbility", instanceId: b1.instanceId, effectId: "BS51-077-e2" }) === null, "1つ目の077で【神技】を使える")
    assert(s.players.p1.hand.length === before + 1, "トラッシュの主君を1枚手札に戻した")
    assert(host.cores === 3, "合体先のコア3個をボイドに置いた")
    assert(act(s, "p2", { type: "pass" }) === null, "前提：相手がパスして、自分に優先権が戻る")
    assert(act(s, "p1", { type: "activateAbility", instanceId: b2.instanceId, effectId: "BS51-077-e2" }) !== null, "同じ創界神の2つ目の077は断られる")
    assert(s.players.p1.hand.length === before + 1 && host.cores === 3, "断られたので手札もコアも変わらない")
    assert(!activatableAbilities(s, "p1", host).some((a) => a.effectId === "BS51-077-e2" && a.instanceId === b2.instanceId), "選べる効果の一覧にも出ない")
}

console.log("=== 1b. 別の創界神ネクサスに合体している077は使える／次の自分のターンにはまた使える ===")
{
    const s = game("077-other-host")
    const host1 = putGw(s, "p1", GW_PURPLE, 6)
    const host2 = putGw(s, "p1", GW_PURPLE2, 3)
    const b1 = combine(s, "p1", host1, BRAVE077)
    const b2 = combine(s, "p1", host2, BRAVE077)
    s.players.p1.trashCards.push(SHUKUN, SHUKUN)
    attackFlash(s)
    assert(act(s, "p1", { type: "activateAbility", instanceId: b1.instanceId, effectId: "BS51-077-e2" }) === null, "1つ目の077で使える")
    assert(act(s, "p2", { type: "pass" }) === null, "前提：相手がパスして、自分に優先権が戻る")
    assert(act(s, "p1", { type: "activateAbility", instanceId: b2.instanceId, effectId: "BS51-077-e2" }) === null, "別の創界神ネクサスと合体した077は使える")
    s.turn += 2
    s.players.p1.trashCards.push(SHUKUN)
    assert(act(s, "p2", { type: "pass" }) === null, "前提：次のターンでも相手がパスして優先権が戻る")
    assert(act(s, "p1", { type: "activateAbility", instanceId: b1.instanceId, effectId: "BS51-077-e2" }) === null, "次のターンにはまた使える（記録は前のターンのもの）")
}

console.log("=== 2. 077-1：[ソウルコア]が合体スピリットにあるときだけ相手のスピリットを破壊する ===")
{
    const s = game("077-soul-yes")
    const host = putSpirit(s, "p1", BIG, 1)
    combine(s, "p1", host, BRAVE077)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    soul(s, "p1", host)
    fireTrigger(s, "p1", host, "onAttack")
    assert(!s.players.p2.field.spirits.includes(opp), "ソウルコアがあるので相手のBP7000以下のスピリットを破壊した")
}
{
    const s = game("077-soul-no")
    const host = putSpirit(s, "p1", BIG, 1)
    combine(s, "p1", host, BRAVE077)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const before = s.players.p1.hand.length
    fireTrigger(s, "p1", host, "onAttack")
    assert(s.players.p1.hand.length === before + 1, "ソウルコアが無くても1枚ドローはする")
    assert(s.players.p2.field.spirits.includes(opp), "ソウルコアが無いので破壊しない")
}

console.log("=== 3. 084-3：相手のメインステップに、赤1色・白1色の創界神ネクサスのシンボルが0になる ===")
{
    const s = game("084-zero")
    putNexus(s, "p1", NEX084, 1) // Lv2
    const red = putGw(s, "p2", GW_RED, 0)
    const white = putGw(s, "p2", GW_WHITE, 0)
    const blue = putGw(s, "p2", GW_BLUE, 0)
    const twoColor = putGw(s, "p2", GW_RED, 0)
    combine(s, "p2", twoColor, WHITE_BRAVE) // 赤＋白＝2色
    const own = putGw(s, "p1", GW_RED, 0)
    s.turnPlayer = "p2"
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(red.symbolsZeroContinuous === true, "相手の赤1色の創界神はシンボル0")
    assert(white.symbolsZeroContinuous === true, "相手の白1色の創界神はシンボル0")
    assert(blue.symbolsZeroContinuous !== true, "相手の青1色は0にならない")
    assert(twoColor.symbolsZeroContinuous !== true, "2色になった創界神は0にならない")
    assert(own.symbolsZeroContinuous !== true, "自分の創界神は0にならない")
    s.turnPlayer = "p1"
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(red.symbolsZeroContinuous !== true, "相手のメインステップ以外では0にならない")
}

console.log("=== 4. X02-1：自分のコアが0個の間だけ相手の効果を受けない ===")
{
    const s = game("x02-immune")
    const x = putSpirit(s, "p1", X02, 0)
    assert(hasFullEffectImmunity(s, "p1", x, "magic", "opponent") === true, "コア0個では相手の効果を受けない")
    x.cores = 1
    refreshLevelAsOverrides(s)
    assert(hasFullEffectImmunity(s, "p1", x, "magic", "opponent") !== true, "コア1個以上では耐性が消える")
}

console.log("=== 5. RV009-2：合体先の創界神ネクサスのコア4個で自分のスピリットは最高Lv、3個で元のLv ===")
{
    const s = game("rv009-lv")
    const gw = putGw(s, "p1", GW_BLUE, 4)
    combine(s, "p1", gw, BRAVE_RV009)
    const sp = putSpirit(s, "p1", BIG, 1)
    assert(currentLevel(sp).level === 3, "コア4個で最高Lv（3）")
    gw.cores = 3
    refreshLevelAsOverrides(s)
    assert(currentLevel(sp).level === 1, "コア3個では元のLv（1）")
}

console.log("=== 6. XX02-1：召喚時にボイドからコア3個を置き、手札・トラッシュの化神を1コストずつ払って召喚する ===")
{
    const s = game("xx02-summon")
    const x = putSpirit(s, "p1", XX02, 1) // Lv1（召喚時の効果は Lv1〜3 で働く）
    s.players.p1.hand = [X02]
    s.players.p1.trashCards = [X02]
    const before = s.players.p1.field.spirits.length
    fireSummonTrigger(s, "p1", x)
    assert(x.cores === 4, "ボイドからコア3個をこのスピリットに置いた")
    assert(s.players.p1.field.spirits.length > before, "化神を召喚した（1コストずつ払える）")
}

console.log("=== 7. XX02-3：自分のアタックステップ開始時、アレックスのコア1個で化神を最高Lvにする ===")
{
    const s = game("xx02-lv")
    const x = putSpirit(s, "p1", XX02, 3) // Lv2
    const alex = putGw(s, "p1", GW_ALEX, 1)
    const kasen = putSpirit(s, "p1", X02, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const lvBefore = currentLevel(kasen).level
    fireStepTriggers(s, "attack")
    assert(alex.cores === 0 && x.cores === 4, "アレックスのコア1個をこのスピリットに置いた（任意の支払い）")
    assert(currentLevel(kasen).level === 3 && currentLevel(kasen).level > lvBefore, "化神は最高Lv（3）として扱う")
    const late = putSpirit(s, "p1", X02, 1)
    refreshLevelAsOverrides(s)
    assert(currentLevel(late).level === 3, "払った後に出た化神も、このターンの間は最高Lvになる")
}
{
    const s = game("xx02-lv-no-pay")
    const x = putSpirit(s, "p1", XX02, 3)
    const alex = putGw(s, "p1", GW_ALEX, 0)
    const kasen = putSpirit(s, "p1", X02, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(alex.cores === 0 && x.cores === 3, "払えなければ置かない")
    assert(currentLevel(kasen).level === 1, "払わなければ最高Lvにならない")
}

console.log("=== 8. 084-2：相手の効果で武竜が手札に戻るとき、手札1枚を破棄すると同じ状態で残る ===")
{
    const s = game("084-stay", true)
    putNexus(s, "p1", NEX084, 1) // Lv1・Lv2
    const bushu = putSpirit(s, "p1", BUSHU, 4)
    bushu.isRested = true
    s.players.p1.hand = [VANILLA, VANILLA]
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { family: "武竜" } } as never)
    assert(act(s, "p1", { type: "resolveChoice", option: "フィールドに残る" } as never) === null, "残ることを選んだ")
    assert(act(s, "p1", { type: "resolveChoice", cardIndex: 0 } as never) === null, "手札1枚を破棄した")
    assert(s.players.p1.field.spirits.includes(bushu) && bushu.isRested === true && bushu.cores === 4, "同じ状態（疲労・コア4個）でフィールドに残る")
    assert(s.players.p1.hand.length === 1, "破棄したので手札は1枚減った")
}
{
    const s = game("084-decline", true)
    putNexus(s, "p1", NEX084, 1)
    const bushu = putSpirit(s, "p1", BUSHU, 4)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { family: "武竜" } } as never)
    assert(act(s, "p1", { type: "resolveChoice", option: "残らない" } as never) === null, "残らないことを選んだ")
    assert(!s.players.p1.field.spirits.includes(bushu) && s.players.p1.hand.length === 2, "断ると手札に戻る")
}

console.log("=== 9. RV009-1：相手の場に無い色のバースト・マジックは使えない／1色でも重なれば使える ===")
{
    const s = game("rv009-magic")
    const host = putSpirit(s, "p1", BIG, 1)
    combine(s, "p1", host, BRAVE_RV009)
    putSpirit(s, "p2", VANILLA, 1) // 相手の場は赤だけ
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [BLUE_MAGIC]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "相手の場に無い青のマジックは使えない")
    s.players.p2.hand = [RED_MAGIC]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "赤のマジックは使える")
}

console.log("=== 10. X02-3：相手のコア3個をリザーブへ・消滅1体につきライフ1減る・紫の創界神のコア3個で相手のリザーブのコア5個までをトラッシュへ ===")
{
    // 2体とも消滅（コアは1個と2個で合計3個）：ライフは2減り、払えば後半も解決する
    const s = game("x02-vanish")
    const x = putSpirit(s, "p1", X02, 3)
    const gw = putGw(s, "p1", GW_PURPLE, 3)
    const a = putSpirit(s, "p2", VANILLA, 1)
    const b = putSpirit(s, "p2", VANILLA, 2)
    const life0 = s.players.p2.life
    fireTrigger(s, "p1", x, "onAttack")
    assert(!s.players.p2.field.spirits.includes(a) && !s.players.p2.field.spirits.includes(b), "相手のコア3個で2体とも消滅した")
    assert(s.players.p2.life === life0 - 2, "消滅2体につき相手のライフが2減った")
    assert(gw.cores === 0, "払うことで紫の創界神のコア3個をトラッシュに置いた")
    assert(s.players.p2.reserve === 10 + 3 + 2 - 5, "相手のリザーブのコア5個をトラッシュに置いた（前半のリザーブ分を含む）")
}
{
    // 紫の創界神がいなければ後半は払えず、相手のリザーブは減らない
    const s = game("x02-no-pay")
    const x = putSpirit(s, "p1", X02, 3)
    const a = putSpirit(s, "p2", VANILLA, 1)
    const b = putSpirit(s, "p2", VANILLA, 2)
    const life0 = s.players.p2.life
    fireTrigger(s, "p1", x, "onAttack")
    assert(s.players.p2.life === life0 - 2 && !s.players.p2.field.spirits.includes(a) && !s.players.p2.field.spirits.includes(b), "前半（消滅とライフ減少）は解決する")
    assert(s.players.p2.reserve === 10 + 3 + 2, "払えないので相手のリザーブは減らない")
}
{
    // 消滅が無くても後半は払える（コア3個は残りの1体から取る）
    const s = game("x02-no-vanish")
    const x = putSpirit(s, "p1", X02, 3)
    const gw = putGw(s, "p1", GW_PURPLE, 3)
    putSpirit(s, "p2", VANILLA, 5)
    const life0 = s.players.p2.life
    fireTrigger(s, "p1", x, "onAttack")
    assert(s.players.p2.life === life0, "消滅が無いのでライフは減らない")
    assert(gw.cores === 0 && s.players.p2.reserve === 10 + 3 - 5, "消滅が無くても紫の創界神のコアを払って後半を解決する")
}

{
    // 払うかは任意：断れば紫の創界神のコアは減らず、相手のリザーブも減らない（前半は解決する）
    const s = game("x02-decline", true)
    const x = putSpirit(s, "p1", X02, 3)
    const gw = putGw(s, "p1", GW_PURPLE, 3)
    const a = putSpirit(s, "p2", VANILLA, 3) // 1体に3個（置き先が1つなので対象は自動で決まる）
    const life0 = s.players.p2.life
    fireTrigger(s, "p1", x, "onAttack")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "後半の支払いを断る")
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(s.players.p2.life === life0 - 1 && !s.players.p2.field.spirits.includes(a), "前半（消滅とライフ減少）は解決する")
    assert(gw.cores === 3 && s.players.p2.reserve === 10 + 3 + 1, "断ったので紫の創界神のコアも相手のリザーブも減らない")
}

console.log("すべてのチェックに合格しました 🎉（part2284）")
