// smoke パート1297（BS29 u07：F12① lifeDamageReplace のライフを動かさない置換／F12② lifeGuard の per:"spirit" にアルティメットを含める／
// F13① TargetFilter.costIgnoringBraves／F13② revealOpponentBurst の then（色は action で運ぶ）／F13③ ネクサス破壊の suppressOwnEffects／
// F14 reviveOnDestroy.when.killerFilter。issue #880）
// 新しい部品（F12・F13・F14）の場面だけを入れる（既存の部品だけの節は書かない）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"
import { magicTargetMissing} from "../../server/src/logic/magic/targetRequirement"
import { isTrashWaiting } from "../../shared/rules/waiting"
import { runTurnStart} from "./helpers"

const EAGLE = "BS29-005" // ベアードイーグル（赤スピリット・コスト4。005-2：ブロックされなかったとき、ライフを減らすかわりにドローできる）
const RHINO = "BS29-026" // シールドライノス（白スピリット・コスト4。026-2Lv2：ライフはスピリット/合体していないアルティメット1体から1まで）
const HYDRA = "BS29-053" // アルティメット・インペリアルハイドラ（青アルティメット・コスト7。053-2：Uトリガーヒットでブレイヴをコスト0として扱いコスト7を破壊）
const HAMMER = "BS29-082" // ハンマーインパクト（青マジック・コスト3。082-1：バーストをオープンし、そのカード以外の色のスピリット1体とネクサス1つを破壊。効果は発揮されない）
const REGULUS = "BS29-060" // 獅甲の盾レグルス（白ブレイヴ・コスト2。060-3：相手の合体していないスピリット/アルティメットに破壊されたとき疲労状態で残れる）
const RYUMAN = "BS29-041" // 龍剣聖リューマン・マスターエッジ（赤アルティメット・コスト3。Lv3 BP5000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ。BP1000）
const RED5 = "BS01-016" // スケルトン・ジョウ（赤・コスト5。Lv1 BP5000）
const GOLEM = "BS03-101" // ボルカノ・ゴレム（青・コスト8。Lv1 BP6000）
const TAIGA = "BS03-099" // 虎拳士タイガ（青・コスト7。Lv1 BP5000）
const METEOR = "BS07-056" // 隕石落下地点（赤ネクサス。破壊されたとき相手のBP3000以下すべてを破壊する）
const CASTLE = "SD16-008" // 鉄壁なる巨人城塞（青ネクサス。自分の青ネクサスが破壊されるとき疲労して残せる）
const SHIP = "BS14-090" // 勇壮なる船上都市（青ネクサス。合体BP+を0にするだけの常時効果）
const TRUMP = "BS14-071" // トランプン（黄ブレイヴ・コスト4。合体条件：コスト4以上）
const OLDGUARD = "BS15-005" // BS15-005（source の無い lifeGuard per:"spirit" の既存カード）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "white", p2: "red"})
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putCombined(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs?? []), { slot: "single", instanceId: brave.instanceId}]
    refreshLevelAsOverrides(s)
    return brave
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    assert(act(s, pid, { type: "attack", instanceId: inst.instanceId}) === null, "アタック宣言が通る")
}
// 非対話でバトルを最後まで進める（フラッシュはパス、ブロックせずライフで受ける）
function finishBattle(s: GameState, defender: PlayerId): void {
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]!})
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0]?? ""})
            else act(s, pc.pid, { type: "resolveChoice"})
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass"})
            continue
        }
        const e = act(s, defender, { type: "takeLife"})
        if (e) throw new Error(`バトルが進まない: ${e}`)
    }
    assert(!s.battle, "バトルが終わった")
}
// ブロックされたバトルを最後まで進める（フラッシュはパス）
function finishBlockedBattle(s: GameState): void {
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]!})
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0]?? ""})
            else act(s, pc.pid, { type: "resolveChoice"})
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass"})
            continue
        }
        break
    }
    assert(!s.battle, "ブロックされたバトルが終わった")
}
// ライフ置換の確認だけ指定どおりに答え、バトルを最後まで進める（accept=true で承認、false で断る）
function finishBattleWithReplace(s: GameState, defender: PlayerId, accept: boolean): void {
    let sawConfirm = false
    for (let guard = 0; guard < 60 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.lifeDamageReplace) {
                sawConfirm = true
                if (accept) act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? ""})
                else act(s, pc.pid, { type: "resolveChoice"})
            } else if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]!})
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0]?? ""})
            else act(s, pc.pid, { type: "resolveChoice"})
            continue
        }
        if (s.isFlashTiming) {
            act(s, s.priorityPlayer, { type: "pass"})
            continue
        }
        const e = act(s, defender, { type: "takeLife"})
        if (e) throw new Error(`バトルが進まない: ${e}`)
    }
    assert(sawConfirm, "ライフ置換の確認が出た")
    assert(!s.battle, "バトルが終わった")
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(EAGLE).name === "ベアードイーグル" && getCard(EAGLE).type === "spirit", "005はベアードイーグル")
    assert(getCard(RHINO).name === "シールドライノス" && getCard(RHINO).type === "spirit", "026はシールドライノス")
    assert(getCard(HYDRA).name === "アルティメット・インペリアルハイドラ" && getCard(HYDRA).type === "ultimate" && getCard(HYDRA).cost === 7, "053はハイドラ（コスト7）")
    assert(getCard(HAMMER).name === "ハンマーインパクト" && getCard(HAMMER).type === "magic", "082はハンマーインパクト")
    assert(getCard(REGULUS).name === "獅甲の盾レグルス" && getCard(REGULUS).type === "brave" && getCard(REGULUS).cost === 2, "060はレグルス（ブレイヴ・コスト2）")
    const e2 = getCard(EAGLE).effects.find((e) => e.id === "BS29-005-e2")
    assert(e2!== undefined && e2.kind === "lifeDamageReplace" && e2.noLifeReduction === true, "005-2は noLifeReduction の lifeDamageReplace")
    const r2 = getCard(RHINO).effects.find((e) => e.id === "BS29-026-e2")
    assert(r2!== undefined && r2.kind === "globalConstraint" && r2.constraint.type === "lifeGuard" && r2.constraint.per === "spirit" && JSON.stringify(r2.constraint.source).includes("\"ultimate\""), "026-2は source にアルティメットを含む lifeGuard")
    const h1 = getCard(HYDRA).effects.find((e) => e.id === "BS29-053-e1")
    assert(h1!== undefined && JSON.stringify(h1).includes("\"costIgnoringBraves\":7"), "053のヒット破壊は costIgnoringBraves:7")
    const m1 = getCard(HAMMER).effects.find((e) => e.id === "BS29-082-e1")
    assert(m1!== undefined && m1.kind === "magic" && m1.action.type === "revealOpponentBurst" && (m1.action.then?.length?? 0) === 2 && JSON.stringify(m1.action).includes("colorNotInRevealed"), "082-1は then を持つ revealOpponentBurst")
    const g2 = getCard(REGULUS).effects.find((e) => e.id === "BS29-060-e2")
    assert(g2!== undefined && g2.kind === "reviveOnDestroy" && g2.when.killerFilter!== undefined && g2.when.killerFilter.combined === false, "060-3は killerFilter（combined:false）の reviveOnDestroy")
}

console.log("=== F12① 005-2 動く（非対話）：ライフは減らず、ドローする ===")
{
    const s = game("part1297-005a")
    const eagle = put(s, "p1", EAGLE, 1)
    attack(s, "p1", eagle)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 5, "置換が実行されたのでライフは減らない")
    assert(s.players.p2.reserve === 10, "ライフのコアは動いていない")
    assert(s.players.p1.hand.length === 2, "アタック時のドロー1枚＋置換のドロー1枚")
    assert(s.players.p1.deck.length === 38, "デッキは2枚減った")
}

console.log("=== F12① 005-2 動く（対話・発動する）：ライフは減らず、ドローする ===")
{
    const s = game("part1297-005b", true)
    const eagle = put(s, "p1", EAGLE, 1)
    attack(s, "p1", eagle)
    finishBattleWithReplace(s, "p2", true)
    assert(s.players.p2.life === 5, "発動を選んだのでライフは減らない")
    assert(s.players.p1.hand.length === 2, "アタック時のドロー1枚＋置換のドロー1枚")
}

console.log("=== F12① 005-2 断る（対話）：通常のライフ減少になる ===")
{
    const s = game("part1297-005c", true)
    const eagle = put(s, "p1", EAGLE, 1)
    attack(s, "p1", eagle)
    finishBattleWithReplace(s, "p2", false)
    assert(s.players.p2.life === 4, "断ったのでライフが1個減る")
    assert(s.players.p2.reserve === 11, "ライフのコア1個がリザーブへ")
    assert(s.players.p1.hand.length === 1, "ドローはアタック時の1枚だけ")
}

console.log("=== F12① 005-2 動かない：デッキが0枚では提示されず、通常のライフ減少になる ===")
{
    const s = game("part1297-005d")
    s.players.p1.deck = []
    const eagle = put(s, "p1", EAGLE, 1)
    attack(s, "p1", eagle)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "ドローできないので置換は提示されず、ライフが1個減る")
    assert(s.players.p1.hand.length === 0, "ドローは起きない")
}

console.log("=== F12② 026-2 動く：同じスピリットからはターンに1までしか減らない（別のスピリットからは減る） ===")
{
    const s = game("part1297-026a")
    const rhino = put(s, "p2", RHINO, 3) // Lv2
    putCombined(s, "p2", rhino, TRUMP)
    const a1 = put(s, "p1", VANILLA, 1)
    const a2 = put(s, "p1", VANILLA, 1)
    attack(s, "p1", a1)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "1回目のアタックで1個減る")
    a1.isRested = false
    attack(s, "p1", a1)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "同じスピリットの2回目は減らない（1体から1まで）")
    attack(s, "p1", a2)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 3, "別のスピリットからはまた1個減る")
}

console.log("=== F12② 026-2 動く：合体していないアルティメットも1体として数える ===")
{
    const s = game("part1297-026b")
    const rhino = put(s, "p2", RHINO, 3)
    putCombined(s, "p2", rhino, TRUMP)
    const hydra = put(s, "p1", HYDRA, 1) // Lv3（Uトリガーは Lv4 だけ）
    attack(s, "p1", hydra)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "アルティメットの1回目で1個減る")
    hydra.isRested = false
    attack(s, "p1", hydra)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "同じアルティメットの2回目は減らない（アルティメットも個体に含む）")
}

console.log("=== F12② 026-2 動く：合体しているスピリットも1体として数える（Q5153） ===")
{
    const s = game("part1297-026c")
    const rhino = put(s, "p2", RHINO, 3)
    putCombined(s, "p2", rhino, TRUMP)
    const a1 = put(s, "p1", VANILLA, 1)
    putCombined(s, "p1", a1, REGULUS)
    attack(s, "p1", a1)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "合体スピリットの1回目で1個減る")
    a1.isRested = false
    attack(s, "p1", a1)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "合体していても同じスピリットの2回目は減らない")
}

console.log("=== F12② 026-2 動かない：合体しているアルティメットは数えない ===")
{
    const s = game("part1297-026d")
    const rhino = put(s, "p2", RHINO, 3)
    putCombined(s, "p2", rhino, TRUMP)
    const hydra = put(s, "p1", HYDRA, 1)
    putCombined(s, "p1", hydra, REGULUS)
    attack(s, "p1", hydra)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "1回目は通常どおり1個減る")
    hydra.isRested = false
    attack(s, "p1", hydra)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 3, "合体しているアルティメットは対象外なので2回目も減る")
}

console.log("=== F12② 回帰：source の無い既存の lifeGuard（BS15-005）はアルティメットに当たらないまま ===")
{
    const s = game("part1297-026e")
    put(s, "p2", OLDGUARD, 1)
    s.players.p2.burst = VANILLA
    s.players.p2.burstSet = true
    const hydra = put(s, "p1", HYDRA, 1)
    attack(s, "p1", hydra)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 4, "1回目は1個減る")
    hydra.isRested = false
    attack(s, "p1", hydra)
    finishBattle(s, "p2")
    assert(s.players.p2.life === 3, "source の無い per:\"spirit\" はアルティメットを数えないので2回目も減る（従来どおり）")
}

console.log("=== F13① 053-2 動く：ブレイヴをコスト0として数えるとコスト7になる合体スピリットを破壊する ===")
{
    const s = game("part1297-053a")
    const hydra = put(s, "p1", HYDRA, 4) // Lv4（Uトリガーあり）
    const taiga = put(s, "p2", TAIGA, 1) // コスト7
    putCombined(s, "p2", taiga, TRUMP) // ブレイヴ（コスト4）込みでは11、ブレイヴを0と数えると7
    attack(s, "p1", hydra)
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === TAIGA), "ヒット効果で合体スピリットが破壊された")
    assert(s.players.p2.trashCards.includes(TAIGA), "破壊されたスピリットはトラッシュへ")
    finishBattle(s, "p2")
}

console.log("=== F13① 053-2 動かない：ホスト側のコストが7でない合体スピリットと、コスト8は破壊できない ===")
{
    const s = game("part1297-053b")
    const hydra = put(s, "p1", HYDRA, 4)
    const red5 = put(s, "p2", RED5, 1) // コスト5
    putCombined(s, "p2", red5, TRUMP) // 合計は9だが、ブレイヴを0と数えると5
    put(s, "p2", GOLEM, 1) // コスト8
    attack(s, "p1", hydra)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === RED5) && s.players.p2.field.spirits.some((sp) => sp.cardId === GOLEM), "どちらのスピリットも破壊されなかった")
    assert(!s.players.p2.trashCards.includes(RED5) && !s.players.p2.trashCards.includes(GOLEM), "トラッシュにも行っていない")
    finishBattle(s, "p2")
}

console.log("=== F13② 082-1 動く：開いたカード（赤）以外の色のスピリットとネクサスを破壊する ===")
{
    const s = game("part1297-082a")
    s.phase = "main"
    s.players.p2.burst = VANILLA // 赤のカード
    s.players.p2.burstSet = true
    put(s, "p2", GOLEM, 1) // 青スピリット → 破壊される
    put(s, "p2", VANILLA, 1) // 赤スピリット → 破壊されない
    put(s, "p2", CASTLE, 1) // 青ネクサス → 破壊される
    put(s, "p2", METEOR, 0) // 赤ネクサス → 破壊されない
    s.players.p1.hand = [HAMMER]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0}) === null, "ハンマーインパクトを使用できる")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === VANILLA, "青スピリットだけが破壊された")
    assert(s.players.p2.field.nexuses.length === 1 && s.players.p2.field.nexuses[0]!.cardId === METEOR, "青ネクサスだけが破壊された")
    assert(s.players.p2.trashCards.includes(GOLEM) && s.players.p2.trashCards.includes(CASTLE), "破壊された2つはトラッシュへ")
    assert(s.players.p2.burst === VANILLA && s.players.p2.burstSet === true, "オープンしたバーストは元に戻る（セットされたまま）")
}

console.log("=== F13② 082-1 対話：スピリットを選んでからネクサスを選ぶ（then は sequence として解決） ===")
{
    const s = game("part1297-082h", true)
    s.phase = "main"
    s.players.p2.burst = VANILLA // 赤のカード
    s.players.p2.burstSet = true
    const golem = put(s, "p2", GOLEM, 1) // 青スピリット
    const taiga = put(s, "p2", TAIGA, 1) // 青スピリット
    put(s, "p2", VANILLA, 1) // 赤スピリット → 破壊されない
    const castle = put(s, "p2", CASTLE, 1) // 青ネクサス
    const ship = put(s, "p2", SHIP, 1) // 青ネクサス
    put(s, "p2", METEOR, 0) // 赤ネクサス → 破壊されない
    s.players.p1.hand = [HAMMER]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ハンマーインパクトを使用できる")
    // 1つ目の destroy（スピリット）で選択待ちになる。選ぶ前に2つ目は解決されない
    const pc1 = s.pendingChoice
    assert(pc1 !== null && pc1.kind === "target" && pc1.pid === "p1", "スピリットの選択待ちになる")
    assert(pc1!.candidates.includes(golem.instanceId) && pc1!.candidates.includes(taiga.instanceId), "青スピリット2体が候補にある")
    assert(!pc1!.candidates.includes(castle.instanceId) && !pc1!.candidates.includes(ship.instanceId), "ネクサスは最初の選択肢にない")
    assert(s.players.p2.field.nexuses.length === 3, "選ぶ前にネクサスは破壊されていない")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: golem.instanceId }) === null, "青スピリット（ゴレム）を選ぶ")
    assert(isTrashWaiting(golem), "選んだスピリットは破壊待ちになった（場からの除去はバッチの確定時）")
    // 2つ目の destroy（ネクサス）で選択待ちになる
    const pc2 = s.pendingChoice
    assert(pc2 !== null && pc2.kind === "target" && pc2.pid === "p1", "ネクサスの選択待ちになる")
    assert(pc2!.candidates.includes(castle.instanceId) && pc2!.candidates.includes(ship.instanceId), "青ネクサス2つが候補にある")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: castle.instanceId }) === null, "青ネクサス（城塞）を選ぶ")
    assert(s.players.p2.field.nexuses.length === 2 && !s.players.p2.field.nexuses.some((nx) => nx.instanceId === castle.instanceId), "選んだネクサスが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TAIGA) && s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "選ばなかったスピリットは残る")
    assert(s.players.p2.field.nexuses.some((nx) => nx.cardId === SHIP) && s.players.p2.field.nexuses.some((nx) => nx.cardId === METEOR), "選ばなかったネクサスは残る")
    assert(s.players.p2.trashCards.includes(GOLEM) && s.players.p2.trashCards.includes(CASTLE), "破壊された2つはトラッシュへ")
    assert(s.players.p2.burst === VANILLA && s.players.p2.burstSet === true, "オープンしたバーストは元に戻る（セットされたまま）")
}

console.log("=== F13② 082-1 使用可否：バーストが無い／相手のスピリットもネクサスも無いときは使用できない ===")
{
    const s = game("part1297-082b")
    s.phase = "main"
    put(s, "p2", VANILLA, 1)
    assert(magicTargetMissing(s, "p1", getCard(HAMMER), "main") === true, "バーストがセットされていなければ使用できない")
    s.players.p2.burst = VANILLA
    s.players.p2.burstSet = true
    assert(magicTargetMissing(s, "p1", getCard(HAMMER), "main") === false, "バーストと対象がいれば使用できる")
    const t = game("part1297-082c")
    t.phase = "main"
    t.players.p2.burst = VANILLA
    t.players.p2.burstSet = true
    assert(magicTargetMissing(t, "p1", getCard(HAMMER), "main") === true, "相手のスピリットもネクサスも1つもいなければ使用できない")
    put(t, "p2", VANILLA, 1) // 赤スピリットだけ（開いた赤では色で消える）
    assert(magicTargetMissing(t, "p1", getCard(HAMMER), "main") === false, "色で対象が消えるだけなら使用できる")
}

console.log("=== F13③ 動く：suppressOwnEffects のネクサス破壊では、破壊されたネクサス自身の効果は発揮されない ===")
{
    const s = game("part1297-082d")
    put(s, "p2", METEOR, 0)
    put(s, "p1", VANILLA, 1) // BP1000。隕石落下地点の効果（BP3000以下すべて破壊）の対象
    resolveAction(s, "p1", null, { type: "destroy", nexus: "only", count: 1, filter: { nameIs: "隕石落下地点"}, suppressOwnEffects: true}, undefined, undefined, "magic")
    assert(s.players.p2.field.nexuses.length === 0, "ネクサスは破壊された")
    assert(s.players.p2.trashCards.includes(METEOR), "破壊されたネクサスはトラッシュへ")
    assert(s.players.p1.field.spirits.length === 1, "破壊されたネクサス自身の効果は発揮されなかった（自分のスピリットは残る）")
}

console.log("=== F13③ 対照：印が無ければ、破壊されたネクサス自身の効果は発揮される ===")
{
    const s = game("part1297-082e")
    put(s, "p2", METEOR, 0)
    put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "destroy", nexus: "only", count: 1, filter: { nameIs: "隕石落下地点"}}, undefined, undefined, "magic")
    assert(s.players.p1.field.spirits.length === 0, "通常の破壊ではネクサス自身の効果が発揮され、相手のスピリットは破壊された")
}

console.log("=== F13③ 動く：suppressOwnEffects のネクサス破壊では、「フィールドに残す」も出ない ===")
{
    const s = game("part1297-082f")
    put(s, "p2", CASTLE, 1) // 残す側（発生源）
    put(s, "p2", CASTLE, 1) // 破壊される側（青ネクサス）
    resolveAction(s, "p1", null, { type: "destroy", nexus: "only", count: 1, filter: { nameIs: "鉄壁なる巨人城塞"}, suppressOwnEffects: true}, undefined, undefined, "magic")
    assert(s.players.p2.field.nexuses.length === 1, "残す効果が出ないので、破壊されたネクサスはトラッシュへ行く")
    assert(s.players.p2.trashCards.includes(CASTLE), "破壊されたネクサスはトラッシュへ")
}

console.log("=== F13③ 対照：印が無ければ、「フィールドに残す」が発揮される ===")
{
    const s = game("part1297-082g")
    put(s, "p2", CASTLE, 1)
    put(s, "p2", CASTLE, 1)
    resolveAction(s, "p1", null, { type: "destroy", nexus: "only", count: 1, filter: { nameIs: "鉄壁なる巨人城塞"}}, undefined, undefined, "magic")
    assert(s.players.p2.field.nexuses.length === 2, "通常の破壊では残す効果が発揮され、ネクサスは場に残る")
}

console.log("=== F14 060-3 動く：バトルで相手の合体していないスピリットに破壊されたとき、疲労状態で残る ===")
{
    const s = game("part1297-060a")
    const ryuman = put(s, "p1", RYUMAN, 1) // Lv3 BP5000
    putCombined(s, "p1", ryuman, REGULUS)
    const golem = put(s, "p2", GOLEM, 1) // BP6000
    attack(s, "p1", ryuman)
    assert(declareBlock(s, "p2", golem.instanceId) === null, "ブロックできる")
    finishBlockedBattle(s)
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === ryuman.instanceId), "破壊されたがフィールドに残った")
    assert(ryuman.isRested === true, "疲労状態で残った")
    assert(!s.players.p1.trashCards.includes(RYUMAN), "トラッシュには行っていない")
    assert(s.players.p1.field.combinedBraves.length === 1, "ブレイヴは合体したまま")
}

console.log("=== F14 060-3 動く：相打ちで破壊されたときも、疲労状態で残る ===")
{
    const s = game("part1297-060b")
    const ryuman = put(s, "p1", RYUMAN, 1) // BP5000
    putCombined(s, "p1", ryuman, REGULUS)
    const taiga = put(s, "p2", TAIGA, 1) // BP5000（相打ち）
    attack(s, "p1", ryuman)
    assert(declareBlock(s, "p2", taiga.instanceId) === null, "ブロックできる")
    finishBlockedBattle(s)
    assert(s.players.p2.trashCards.includes(TAIGA), "ブロッカーは相打ちで破壊された")
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === ryuman.instanceId), "相打ちでもフィールドに残った")
    assert(ryuman.isRested === true, "疲労状態で残った")
    assert(!s.players.p1.trashCards.includes(RYUMAN), "トラッシュには行っていない")
}

console.log("=== F14 060-3 動く：相手の合体していないスピリットの効果で破壊されたときも残る ===")
{
    const s = game("part1297-060c")
    const ryuman = put(s, "p1", RYUMAN, 1)
    putCombined(s, "p1", ryuman, REGULUS)
    const foe = put(s, "p2", RED5, 1)
    resolveAction(s, "p2", foe, { type: "destroy", count: 1, filter: { kinds: ["ultimate"]}})
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === ryuman.instanceId), "スピリットの効果による破壊でもフィールドに残った")
    assert(ryuman.isRested === true, "疲労状態で残った")
}

console.log("=== F14 060-3 動かない：合体している相手に破壊されたときは残らない ===")
{
    const s = game("part1297-060d")
    const ryuman = put(s, "p1", RYUMAN, 1)
    putCombined(s, "p1", ryuman, REGULUS)
    const golem = put(s, "p2", GOLEM, 1) // BP6000
    putCombined(s, "p2", golem, TRUMP) // 破壊する側が合体している
    attack(s, "p1", ryuman)
    assert(declareBlock(s, "p2", golem.instanceId) === null, "ブロックできる")
    finishBlockedBattle(s)
    assert(s.players.p1.field.ultimates.length === 0, "合体している相手に破壊されたので残らない")
    assert(s.players.p1.trashCards.includes(RYUMAN), "トラッシュへ行った")
}

console.log("=== F14 060-3 動かない：マジックの効果で破壊されたときは残らない（発生源の個体が無い） ===")
{
    const s = game("part1297-060e")
    const ryuman = put(s, "p1", RYUMAN, 1)
    putCombined(s, "p1", ryuman, REGULUS)
    put(s, "p2", RED5, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"]}})
    assert(s.players.p1.field.ultimates.length === 0, "マジックの効果による破壊では残らない")
    assert(s.players.p1.trashCards.includes(RYUMAN), "トラッシュへ行った")
}

console.log("すべてのチェックに合格しました 🎉（part1297）")
