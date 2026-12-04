// smoke パート1195（PROMO14 u06: P14-11 モード選択・P14-33 色指定のシンボル追加・P14-36 アタックステップ召喚の条件・P14-41 合体アルティメットのブレイヴ破壊・P14-X05/X06 トラッシュから戻る）
import { act, assert, createGame, createInstance, destroySpirit, fireSummonTrigger, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { countSymbols } from "../../shared/rules/symbols"

const HEAT = "P14-11" // ヒートアンドクール
const MARLEON = "P14-33" // マーレオン・ハウル（ネクサス）
const PIGEON = "P14-36" // リーフピジョン
const ALFECCA = "P14-41" // 星王剣アルフェッカ（ブレイヴ）
const RUCHIL = "P14-X05" // 闇の導き手ルチル
const LAPIS = "P14-X06" // 光の導き手ラピス
const VAN = "BS01-002" // ロクケラトプス（赤・Lv1 BP1000・バニラ）
const LOW = "BS01-008" // メタルバーン（Lv1 BP3000）
const HIGH = "BS01-089" // デュアルキャノン・ベル（3コアで Lv2 BP5000）
const RENSA = "BS19-044" // 高速機獣オセローダー（【連鎖】）
const KYOKA = "BS19-009" // 流星の剣使いダマスクス（【強化】・系統：剣使）
const GUDO = "BS10-X03" // 巨蟹武神キャンサード（系統：光導）
const ULT = "BS24-058" // アルティメット・ドラグサウルス

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[HEAT, "ヒートアンドクール"], [MARLEON, "マーレオン・ハウル"], [PIGEON, "リーフピジョン"], [ALFECCA, "星王剣アルフェッカ"], [RUCHIL, "闇の導き手ルチル"], [LAPIS, "光の導き手ラピス"], [LOW, "メタルバーン"], [HIGH, "デュアルキャノン・ベル"], [RENSA, "高速機獣オセローダー"], [KYOKA, "流星の剣使いダマスクス"], [ULT, "アルティメット・ドラグサウルス"], [GUDO, "巨蟹武神キャンサード"]]
    for (const [id, n] of names) assert(getCard(id).name === n, `${id} は ${n}`)
    assert(getCard(ULT).type === "ultimate" && getCard(ALFECCA).type === "brave", "ULT はアルティメット・ALFECCA はブレイヴ")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const names = (s: GameState, pid: PlayerId) => s.players[pid].field.spirits.map((i) => getCard(i.cardId).name)

console.log("=== 11-1 動く：BP4000以下を破壊するモード／BPを問わず戻すモード ===")
{
    const s = game("heat-destroy")
    s.players.p1.hand = [HEAT]
    put(s, "p2", LOW, 1)
    put(s, "p2", HIGH, 3)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手スピリットがいればヒートアンドクールを使える")
    assert(s.pendingChoice?.options?.length === 2, "2つのモードが常に全部出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "BP4000以下の相手のスピリット1体を破壊する" }) === null, "破壊モードを選ぶ")
    assert(!names(s, "p2").includes("メタルバーン") && names(s, "p2").includes("デュアルキャノン・ベル"), "BP3000だけが破壊されBP5000は残る")
    const t = game("heat-bounce")
    t.players.p1.hand = [HEAT]
    put(t, "p2", HIGH, 3)
    act(t, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    act(t, "p1", { type: "resolveChoice", option: "相手のスピリット1体を手札に戻す" })
    assert(names(t, "p2").length === 0 && t.players.p2.hand.some((id) => id === HIGH), "BP5000でも戻すモードなら手札へ戻る")
}
console.log("=== 11-1 動かない：相手のスピリットがいなければ使用できない／破壊モードはBP5000に効かない ===")
{
    const s = game("heat-none")
    s.players.p1.hand = [HEAT]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "相手のスピリットが0体なら使用できない")
    const t = game("heat-high")
    t.players.p1.hand = [HEAT]
    put(t, "p2", HIGH, 3)
    act(t, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    act(t, "p1", { type: "resolveChoice", option: "BP4000以下の相手のスピリット1体を破壊する" })
    assert(names(t, "p2").includes("デュアルキャノン・ベル"), "BP5000しかいなければ破壊モードでは何も起きない")
}

console.log("=== 33-1 動く：疲労させて赤を指定、このステップの間だけ赤シンボルが1つ増える ===")
{
    const s = game("marleon-1")
    const nexus = createInstance(MARLEON, s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    const before = countSymbols(s.players.p1, ["red"])
    assert(act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "P14-33-e1" }) === null, "メインステップに起動できる")
    assert(nexus.isRested, "疲労した")
    assert(s.pendingChoice?.kind === "option", "色の指定を聞く")
    assert(act(s, "p1", { type: "resolveChoice", option: "赤" }) === null, "赤を指定")
    assert(countSymbols(s.players.p1, ["red"]) === before + 1, "シンボルが1つ増えた")
    assert((nexus.timedSymbolsAdded ?? []).join() === "red", "追加されたのは赤")
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進む")
    assert(countSymbols(s.players.p1, ["red"]) === before, "ステップが変わると追加シンボルは消える")
}
console.log("=== 33-1 動かない：疲労状態では使えない・Lv1 は1色だけ ===")
{
    const s = game("marleon-rested")
    const nexus = createInstance(MARLEON, s.turn, 0)
    nexus.isRested = true
    s.players.p1.field.nexuses.push(nexus)
    assert(act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "P14-33-e1" }) !== null, "疲労状態のネクサスは起動できない")
    const t = game("marleon-lv1-once")
    const n2 = createInstance(MARLEON, t.turn, 0)
    t.players.p1.field.nexuses.push(n2)
    act(t, "p1", { type: "activateAbility", instanceId: n2.instanceId, effectId: "P14-33-e1" })
    act(t, "p1", { type: "resolveChoice", option: "青" })
    assert((n2.timedSymbolsAdded ?? []).length === 1, "Lv1 は1色ぶん（シンボル1つ）だけ")
}
console.log("=== 33-2 動く：Lv2 は2色（同じ色2つでもよい）を指定してシンボル2つ ===")
{
    const s = game("marleon-2")
    const nexus = createInstance(MARLEON, s.turn, 1)
    s.players.p1.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "P14-33-e2" }) === null, "Lv2 の起動")
    act(s, "p1", { type: "resolveChoice", option: "赤" })
    act(s, "p1", { type: "resolveChoice", option: "赤" })
    assert((nexus.timedSymbolsAdded ?? []).join() === "red,red", "同じ色を2回指定でき、シンボルが2つ増える")
}

console.log("=== 36-2 動く：アタックステップ中の召喚で光導の自分のスピリットすべてにコア1個ずつ ===")
{
    const s = game("pigeon-attack")
    const pigeon = put(s, "p1", PIGEON, 1)
    const ally = put(s, "p1", GUDO, 1)
    const enemy = put(s, "p2", GUDO, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"
    fireSummonTrigger(s, "p1", pigeon)
    assert(ally.cores === 2, "光導の自分のスピリットにコア1個が置かれる")
    assert(pigeon.cores === 1 && enemy.cores === 1, "光導でないピジョン自身・相手のスピリットには置かれない")
}
console.log("=== 36-2 動かない：メインステップの召喚では置かない ===")
{
    const s = game("pigeon-main")
    const pigeon = put(s, "p1", PIGEON, 1)
    const ally = put(s, "p1", GUDO, 1)
    fireSummonTrigger(s, "p1", pigeon)
    assert(ally.cores === 1, "メインステップでは何も置かない")
}

console.log("=== 41-1 動く：ライフ3以下なら相手の合体アルティメットのブレイヴも破壊できる ===")
{
    const s = game("alfecca-ult")
    s.players.p1.life = 3
    const ult = createInstance(ULT, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    attachBrave(s, "p2", ult, createInstance(ALFECCA, s.turn, 0))
    const brave = createInstance(ALFECCA, s.turn, 1)
    s.players.p1.field.spirits.push(brave)
    fireSummonTrigger(s, "p1", brave)
    assert(s.players.p2.field.ultimates.length === 1 && s.players.p2.field.combinedBraves.length === 0, "ブレイヴだけが破壊されアルティメットは残る")
}
console.log("=== 41-1 動かない：ライフ4以上では合体アルティメットのブレイヴは対象外 ===")
{
    const s = game("alfecca-ult-life4")
    s.players.p1.life = 4
    const ult = createInstance(ULT, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    attachBrave(s, "p2", ult, createInstance(ALFECCA, s.turn, 0))
    const brave = createInstance(ALFECCA, s.turn, 1)
    s.players.p1.field.spirits.push(brave)
    fireSummonTrigger(s, "p1", brave)
    assert(s.players.p2.field.combinedBraves.length === 1, "ライフ4では合体アルティメットのブレイヴは破壊されない")
}

console.log("=== X05-1 動く：トラッシュの2枚が、相手に破壊された【連鎖】持ちで手札に戻る ===")
{
    const s = game("ruchil-ok")
    s.players.p1.trashCards = [RUCHIL, RUCHIL]
    const target = put(s, "p1", RENSA, 3)
    destroySpirit(s, "p1", target.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.filter((id) => id === RUCHIL).length === 2, "ルチル2枚とも手札に戻る")
}
console.log("=== X05-1 動かない：自分の効果・【連鎖】なし・手札では戻らない ===")
{
    const s = game("ruchil-self")
    s.players.p1.trashCards = [RUCHIL]
    const target = put(s, "p1", RENSA, 3)
    destroySpirit(s, "p1", target.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s.players.p1.trashCards.includes(RUCHIL), "自分の効果での破壊では戻らない")
    const t = game("ruchil-nokw")
    t.players.p1.trashCards = [RUCHIL]
    const van = put(t, "p1", VAN, 1)
    destroySpirit(t, "p1", van.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(t.players.p1.trashCards.includes(RUCHIL), "【連鎖】を持たないスピリットの破壊では戻らない")
}

console.log("=== X06-1 動く／動かない：【強化】持ちの破壊で戻る・持たなければ戻らない ===")
{
    const s = game("lapis-ok")
    s.players.p1.trashCards = [LAPIS, LAPIS]
    const k = put(s, "p1", KYOKA, 1)
    destroySpirit(s, "p1", k.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.filter((id) => id === LAPIS).length === 2, "ラピス2枚とも手札に戻る")
    const t = game("lapis-ng")
    t.players.p1.trashCards = [LAPIS]
    const van = put(t, "p1", VAN, 1)
    destroySpirit(t, "p1", van.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(t.players.p1.trashCards.includes(LAPIS), "【強化】を持たないスピリットの破壊では戻らない")
}

console.log("=== X05-2 動く：ライフ3以下で手札またはトラッシュの剣刃ブレイヴを召喚できる ===")
{
    const s = game("ruchil-hand")
    s.players.p1.life = 2
    s.players.p1.hand = [ALFECCA]
    const r = put(s, "p1", RUCHIL, 1)
    fireSummonTrigger(s, "p1", r)
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "確認に答える")
    assert(act(s, "p1", { type: "resolveChoice", option: "手札のブレイヴカードを召喚する" }) === null, "手札モード")
    while (s.pendingChoice) assert(act(s, "p1", s.pendingChoice.kind === "target" ? { type: "resolveChoice" } : { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "召喚の選択に答える")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === ALFECCA) && s.players.p1.hand.length === 0, "手札のブレイヴが召喚された")
    const t = game("ruchil-trash")
    t.players.p1.life = 2
    t.players.p1.trashCards = [ALFECCA]
    const r2 = put(t, "p1", RUCHIL, 1)
    fireSummonTrigger(t, "p1", r2)
    act(t, "p1", { type: "resolveChoice", option: "発動する" })
    act(t, "p1", { type: "resolveChoice", option: "トラッシュのブレイヴカードを召喚する" })
    for (let i = 0; i < 6 && t.pendingChoice; i++) act(t, "p1", t.pendingChoice.kind === "target" ? { type: "resolveChoice" } : t.pendingChoice.options ? { type: "resolveChoice", option: t.pendingChoice.options[0]! } : { type: "resolveChoice", cardIndex: 0 })
    assert(t.players.p1.field.spirits.some((i) => i.cardId === ALFECCA) && t.players.p1.trashCards.length === 0, "トラッシュのブレイヴが召喚された")
}
console.log("=== X05-2 動かない：ライフ4以上・手札にもトラッシュにも剣刃ブレイヴがなければ確認も出ない ===")
{
    const s = game("ruchil-life4")
    s.players.p1.life = 4
    s.players.p1.hand = [ALFECCA]
    fireSummonTrigger(s, "p1", put(s, "p1", RUCHIL, 1))
    assert(s.pendingChoice === null, "ライフ4以上は確認も出ない")
    const t = game("ruchil-none")
    t.players.p1.life = 2
    fireSummonTrigger(t, "p1", put(t, "p1", RUCHIL, 1))
    assert(t.pendingChoice === null, "該当がなければ確認も出ない")
}
console.log("=== X06-2 動く／動かない：ライフ3以下で手札の剣使を召喚・手札に剣使がなければ確認なし ===")
{
    const s = game("lapis-summon")
    s.players.p1.life = 3
    s.players.p1.hand = [KYOKA]
    fireSummonTrigger(s, "p1", put(s, "p1", LAPIS, 1))
    assert(s.pendingChoice !== null, "剣使が手札にあれば確認が出る")
    const t = game("lapis-none")
    t.players.p1.life = 3
    fireSummonTrigger(t, "p1", put(t, "p1", LAPIS, 1))
    assert(t.pendingChoice === null, "手札に剣使がなければ確認も出ない")
}

console.log("すべてのチェックに合格しました 🎉（part1195）")
