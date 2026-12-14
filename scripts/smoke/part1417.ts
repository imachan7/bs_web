// smoke パート1417（BS33 u05：BS33-011 ほねずみ N4 actionTaxNegate／BS33-013 ケムリテン F10 suppressOpponentBurst）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { fireTrigger } from "./helpers"

const HONEZUMI = "BS33-011" // ほねずみ（紫・スピリット・コスト1）
const KEMURITEN = "BS33-013" // ケムリテン（紫・スピリット・コスト3）
const SILENT_WALL = "BS01-144" // サイレントウォール（白・マジック・フラッシュ：バトル終了時アタックステップ終了）
const ZEKOO = "SD06-016" // 絶甲氷盾（白・マジック・バースト：ライフ+1＋thenPayフラッシュ：バトル終了時アタックステップ終了）
const SOLE = "BS01-096" // 妖機妃ソール（白・スピリット・破壊時：相手ターンのアタックステップ終了）
const BURST_SUMMON = "BS15-082" // 神閃月下（黄・マジック・バースト：相手の召喚時発揮後）
const BURST_HAND = "BS28-035" // タンク・モービル・マウス（白・スピリット・バースト：相手の効果による手札増加後）
const OTHER_SUMMON = "BS01-030" // 召喚時1ドロー（紫・スピリット・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HONEZUMI).name === "ほねずみ" && getCard(HONEZUMI).type === "spirit", "HONEZUMIはほねずみ")
    assert(getCard(KEMURITEN).name === "ケムリテン" && getCard(KEMURITEN).type === "spirit", "KEMURITENはケムリテン")
    assert(getCard(SILENT_WALL).name === "サイレントウォール" && getCard(SILENT_WALL).type === "magic", "SILENT_WALLはサイレントウォール")
    assert(getCard(ZEKOO).name === "絶甲氷盾" && getCard(ZEKOO).type === "magic", "ZEKOOは絶甲氷盾")
    assert(getCard(SOLE).name === "妖機妃ソール" && getCard(SOLE).type === "spirit", "SOLEは妖機妃ソール")
    assert(getCard(BURST_SUMMON).name === "神閃月下", "BURST_SUMMONは神閃月下")
    assert(getCard(BURST_HAND).name === "タンク・モービル・マウス", "BURST_HANDはタンク・モービル・マウス")
    assert(getCard(OTHER_SUMMON).type === "spirit" && getCard(OTHER_SUMMON).cost === 3, "OTHER_SUMMONはコスト3スピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoulCore = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, withSoulCore ? cores - 1 : cores)
    s.players[pid].field.spirits.push(inst)
    if (withSoulCore) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
    return inst
}

function startBattle(s: GameState, attackerId: string): void {
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
}

console.log("=== 1. N4 動く：ソウルコア1個のみで消滅しながら割り込み、相手は2コスト払えず無効 ===")
{
    const s = game("n4-deplete-unpayable")
    const hone = put(s, "p1", HONEZUMI, 1, true)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.hand.push(SILENT_WALL)
    s.players.p2.reserve = 5 // サイレントウォールに4コスト払い残り1（追加2コスト払えない）
    startBattle(s, atk.instanceId)
    handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1, timing: "flash" })
    assert(s.players.p1.soulCore?.zone === "trash", "ほねずみのソウルコアがトラッシュへ移動")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === hone.instanceId), "ソウルコア1個のみのほねずみは消滅する")
    assert(s.endAttackStepAfterBattle === false, "2コスト払えずアタックステップ終了は無効になる")
    assert(s.players.p2.reserve === 1, "払えない2コストは引かれない")
}

console.log("=== 2. N4 動く：対話モードで相手が2コスト支払えばアタックステップ終了が成立 ===")
{
    const s = game("n4-paid", true)
    const hone = put(s, "p1", HONEZUMI, 2, true)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.hand.push(SILENT_WALL)
    s.players.p2.reserve = 6 // 4コスト＋追加2コスト
    startBattle(s, atk.instanceId)
    handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1, timing: "flash" })
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.actionTaxNegate !== undefined, "p1にほねずみ割り込みの確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発揮する" })
    assert(s.players.p1.soulCore?.zone === "trash", "p1のソウルコアがトラッシュへ")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === hone.instanceId && x.cores === 1), "通常コア1個が残るためほねずみは場に残る")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.effectCostPay?.need === 2, "p2に2コスト支払いの確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: "支払う" })
    assert(s.endAttackStepAfterBattle === true, "2コスト支払えばアタックステップ終了が成立")
    assert(s.players.p2.reserve === 0, "p2が追加の2コストを支払った")
}

console.log("=== 3. N4 動く：対話モードで相手が2コスト支払わないを選ぶと無効 ===")
{
    const s = game("n4-declined-pay", true)
    put(s, "p1", HONEZUMI, 2, true)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.hand.push(SILENT_WALL)
    s.players.p2.reserve = 6
    startBattle(s, atk.instanceId)
    handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1, timing: "flash" })
    handleAction(s, "p1", { type: "resolveChoice", option: "発揮する" })
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.effectCostPay?.need === 2, "p2に2コスト支払いの確認が出る")
    handleAction(s, "p2", { type: "resolveChoice" }) // 支払わない
    assert(s.endAttackStepAfterBattle === false, "支払わなければアタックステップ終了は無効")
    assert(s.players.p2.reserve === 2, "支払わないを選んだので残り2コアはそのまま")
}

console.log("=== 4. N4 動く：絶甲氷盾のバースト→フラッシュで終了だけ無効、ライフ回復は残る（Q5516） ===")
{
    const s = game("n4-zekoo")
    put(s, "p1", HONEZUMI, 2, true)
    const atk = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", ZEKOO)
    s.players.p2.life = 4
    s.players.p2.reserve = 3 // ライフ減少で+1され4コアになりフラッシュ4コストは払えるが、追加2コストは払えない
    startBattle(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    // ライフ4→3（アタック）→4（絶甲氷盾バーストで+1）。終了だけ無効なのでアタックステップは続行
    assert(s.players.p2.life === 4, "絶甲氷盾のバースト効果（ライフ+1）は巻き戻らず残る")
    assert(s.players.p1.soulCore?.zone === "trash", "ほねずみが絶甲氷盾のフラッシュ終了に割り込んだ")
    assert(s.phase === "attack" && s.turnPlayer === "p1", "終了が無効になりp1のアタックステップが終了しない")
}

console.log("=== 5. N4 動かない：ソウルコアがリザーブ／断る／スピリット効果 ===")
{
    // 5a: ソウルコアがリザーブにある間は割り込めない
    const s1 = game("n4-no-soulcore")
    put(s1, "p1", HONEZUMI, 1, false)
    const atk1 = put(s1, "p1", VANILLA, 1)
    s1.players.p2.hand.push(SILENT_WALL)
    s1.players.p2.reserve = 4
    startBattle(s1, atk1.instanceId)
    handleAction(s1, "p2", { type: "castMagic", handIndex: s1.players.p2.hand.length - 1, timing: "flash" })
    assert(s1.endAttackStepAfterBattle === true, "ソウルコアが乗っていないほねずみは割り込めない")

    // 5b: 対話モードでほねずみを断ればそのまま成立
    const s2 = game("n4-decline-hone", true)
    put(s2, "p1", HONEZUMI, 2, true)
    const atk2 = put(s2, "p1", VANILLA, 1)
    s2.players.p2.hand.push(SILENT_WALL)
    s2.players.p2.reserve = 4
    startBattle(s2, atk2.instanceId)
    handleAction(s2, "p2", { type: "castMagic", handIndex: s2.players.p2.hand.length - 1, timing: "flash" })
    assert(s2.pendingChoice?.pid === "p1" && s2.pendingChoice.actionTaxNegate !== undefined, "割り込み確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" }) // 断る
    assert(s2.players.p1.soulCore?.zone === "instance", "断ったのでソウルコアは動かない")
    assert(s2.endAttackStepAfterBattle === true, "断ったのでサイレントウォールはそのまま成立")

    // 5c: スピリットの「アタックステップを終了する」効果には割り込めない
    const s3 = game("n4-spirit-effect")
    put(s3, "p1", HONEZUMI, 2, true)
    const sole = put(s3, "p2", SOLE, 1)
    s3.players.p2.reserve = 0
    s3.phase = "attack"
    fireTrigger(s3, "p2", sole, "onDestroy")
    assert(s3.players.p1.soulCore?.zone === "instance", "スピリットの効果にはほねずみは割り込めない")
    assert(s3.endAttackStepAfterBattle === true, "妖機妃ソールのアタックステップ終了はそのまま成立")
}

console.log("=== 6. F10 動く：トラッシュにソウルコアありで召喚時発揮後バーストを抑止 ===")
{
    const s = game("f10-summon-burst-blocked")
    moveSoulCore(s.players.p1, { zone: "trash" })
    placeBurst(s, "p2", BURST_SUMMON)
    s.players.p1.hand.push(KEMURITEN)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 })
    assert(s.players.p1.hand.length === handBefore, "召喚して-1、1枚ドローして手札枚数は同じ")
    assert(s.players.p2.burst === BURST_SUMMON, "トラッシュにソウルコアがあるので相手の召喚時発揮後バーストは発動できない")
}

console.log("=== 7. F10 動く：トラッシュにソウルコアありで手札増加後バーストも抑止 ===")
{
    const s = game("f10-hand-burst-blocked")
    moveSoulCore(s.players.p1, { zone: "trash" })
    placeBurst(s, "p2", BURST_HAND)
    s.players.p1.hand.push(KEMURITEN)
    handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 })
    assert(s.players.p2.burst === BURST_HAND, "トラッシュにソウルコアがあるので相手の手札増加後バーストも発動できない")
}

console.log("=== 8. F10 動かない：ソウルコアがリザーブなら相手のバーストは発動する ===")
{
    const s = game("f10-no-trash-soulcore")
    // デフォルトでソウルコアはリザーブ
    placeBurst(s, "p2", BURST_SUMMON)
    s.players.p1.hand.push(KEMURITEN)
    handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 })
    assert(s.players.p2.burst === null, "ソウルコアがリザーブにあるので相手の召喚時発揮後バーストが発動した")
}

console.log("=== 9. F10 動かない：後の別の召喚時効果では相手のバーストは止まらない ===")
{
    const s = game("f10-next-summon-not-blocked")
    moveSoulCore(s.players.p1, { zone: "trash" })
    placeBurst(s, "p2", BURST_SUMMON)
    s.players.p1.hand.push(KEMURITEN)
    handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 })
    assert(s.players.p2.burst === BURST_SUMMON, "ケムリテンの召喚時では抑止される")
    s.players.p1.hand.push(OTHER_SUMMON)
    handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 })
    assert(s.players.p2.burst === null, "続く別の召喚時効果では相手のバーストが発動する")
}

console.log("すべてのチェックに合格しました 🎉（part1417）")
