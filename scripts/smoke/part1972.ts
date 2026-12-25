// smoke パート1972（BSC31 u05・u07：044・045・052・CP02・CP04・X03。部品 F31-7〜13。docs/design/BSC31_PLAN.md・BSC31_PARTS.md）
import {
    act, assert, createGame, createInstance, destroySpirit, effectiveBp, enableSoulCore, getCard,
    handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attackHandDiscardRequirement, handCardBanned } from "../../shared/rules"
import { attachBrave } from "../../server/src/logic/brave"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SONG = "BSC28-055" // ロマンティックフライト（歌マジック・コスト2）
const PRIV = "BSC16-001" // ラン・ブレイセア（詩姫/私服・コスト0）

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 30
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.burst = null
        p.burstSet = false
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const t = getCard(cardId).type
    if (t === "ultimate") f.ultimates.push(inst)
    else if (t === "nexus") f.nexuses.push(inst)
    else if (t === "magic") f.magics.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some((x) => x.instanceId === inst.instanceId)
const hasCard = (s: GameState, pid: PlayerId, cardId: string) => s.players[pid].field.spirits.some((x) => x.cardId === cardId)
function ok(err: string | null, label: string) {
    assert(err === null, `${label}${err === null ? "" : `（${err}）`}`)
}
function settle(s: GameState, label: string) {
    for (let i = 0; i < 24 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }), `${label}: 選択（${pc.prompt}）`)
        else if (pc.kind === "target") ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), `${label}: 対象選択`)
        else if (pc.kind === "card") ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }), `${label}: カード選択`)
        else ok(handleAction(s, pc.pid, { type: "resolveChoice" }), `${label}: 選択を終える`)
    }
    assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}
function summon(s: GameState, pid: PlayerId, cardId: string, label: string) {
    s.players[pid].hand = [cardId, ...s.players[pid].hand]
    ok(act(s, pid, { type: "summon", handIndex: 0 }), label)
    settle(s, label)
}
function attack(s: GameState, pid: PlayerId, inst: { instanceId: string }, label: string) {
    ok(act(s, pid, { type: "attack", instanceId: inst.instanceId }), label)
    settle(s, label)
}

console.log("=== 前提: カードの機械確認 ===")
for (const [id, name, cost] of [
    ["BSC31-044", "［学園制服］ゲイル・フェニーク", 4],
    ["BSC31-045", "［学園制服］アリス", 3],
    ["BSC31-052", "美しきダイビングスポット", 4],
    ["BSC31-CP02", "仮面女子Rockな萌姫モア", 5],
    ["BSC31-CP04", "駆け抜ける八咫烏の煌き 孫市", 6],
    ["BSC31-X03", "［学園制服］ディアナ・フルール", 6],
] as const) assert(getCard(id).name === name && getCard(id).cost === cost, `${id} は ${name}`)

console.log("=== 044-1/2 ===")
{
    const s = game("044-1")
    s.players.p1.deck = [VAN, "BSC31-043", VAN, ...Array.from({ length: 37 }, () => VAN)]
    summon(s, "p1", "BSC31-044", "044召喚")
    assert(s.players.p1.hand.includes("BSC31-043"), "ダブルビビッド1枚を手札に加える")
}
{
    const s = game("044-2", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-044", 3) // Lv2
    s.players.p1.hand = ["BSC31-X05"] // 制服でないゲイル
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "044でアタック")
    settle(s, "044-2")
    assert(hasCard(s, "p1", "BSC31-X05"), "制服でない同名が召喚される")
    assert(s.players.p1.hand.includes("BSC31-044"), "自身は手札に戻る")
}

console.log("=== 045 制服の破壊時バウンスとドロー ===")
{
    // 別の制服を戻してドロー
    const s = game("045-other")
    put(s, "p1", "BSC31-045", 1)
    const ally = put(s, "p1", "BSC31-043", 1) // 制服
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    settle(s, "045-other")
    assert(s.players.p1.hand.includes("BSC31-043"), "破壊された制服が手札に戻る")
    assert(s.players.p1.hand.length === handBefore + 2, "戻した分＋ドロー1枚で手札+2")
}
{
    // 自身を戻してもドローしない（Q12200）
    const s = game("045-self")
    const me = put(s, "p1", "BSC31-045", 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    settle(s, "045-self")
    assert(s.players.p1.hand.includes("BSC31-045"), "自身は手札に戻る")
    assert(s.players.p1.hand.length === handBefore + 1, "自身を戻したときはドローしない")
}
{
    // 045が2体いて、もう1体が効果を使えばドローできる（対話で順番を選ぶ）
    const s = game("045-two", "main", "p1", true)
    const other = put(s, "p1", "BSC31-045", 1)
    const me = put(s, "p1", "BSC31-045", 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    // 順番選び等が出たら、場に残る045の効果を優先して答える（settle は先頭候補）
    settle(s, "045-two")
    assert(s.players.p1.hand.includes("BSC31-045"), "破壊された045が手札に戻る")
    assert(onField(s, "p1", other), "もう1体の045は場に残る")
    assert(s.players.p1.hand.length >= handBefore + 1, "手札に戻った分は増える")
}

console.log("=== 052-1 アタック時手札破棄 ===")
{
    const s = game("052-1", "attack", "p2", true)
    put(s, "p1", "BSC31-052", 0)
    const attacker = put(s, "p2", VAN, 1) // コスト1
    s.players.p2.hand = [VAN, VAN]
    const req = attackHandDiscardRequirement(s, "p2", attacker)
    assert(req.count === 1 && req.eligibleHandIndices.length === 2, "コスト3以下は手札1枚破棄が要る")
    ok(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }), "052下でアタック宣言")
    assert(s.pendingChoice?.attackDiscardPick !== undefined, "破棄する手札の選択待ちが出る")
    settle(s, "052-1")
    assert(s.players.p2.trashCards.includes(VAN) && s.players.p2.hand.length === 1, "選んだ手札1枚を破棄してアタック")
    assert(s.battle?.attackerInstanceId === attacker.instanceId, "アタックが成立している")
}
{
    // 手札が無ければアタックできない
    const s = game("052-1-nohand", "attack", "p2")
    put(s, "p1", "BSC31-052", 0)
    const attacker = put(s, "p2", VAN, 1)
    s.players.p2.hand = []
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) !== null, "手札が無ければアタックできない")
}
{
    // コスト4以上は破棄なし
    const s = game("052-1-cost4", "attack", "p2")
    put(s, "p1", "BSC31-052", 0)
    const attacker = put(s, "p2", "BSC31-043", 1) // コスト4
    s.players.p2.hand = [VAN]
    attack(s, "p2", attacker, "コスト4でアタック")
    assert(s.players.p2.hand.length === 1, "コスト4以上は破棄しない")
}
{
    // オンステージにも破棄が要る（Q26951）
    const s = game("052-1-onstage", "attack", "p2", true)
    put(s, "p1", "BSC31-052", 0)
    const me = put(s, "p2", "BSC16-005", 1) // サヤ・シャイン コスト3・オンステージ
    const effectId = getCard("BSC16-005").effects.find((e) => e.kind === "activated" && e.timing === "attackInstead")?.id
    assert(effectId !== undefined, "前提：オンステージ効果がある")
    s.players.p2.hand = ["BSC16-006", VAN, VAN] // 衣装「サヤ・シャイン」＋破棄候補
    ok(act(s, "p2", { type: "activateAbility", instanceId: me.instanceId, effectId: effectId! }), "オンステージ起動")
    assert(s.pendingChoice?.attackDiscardPick !== undefined, "オンステージでも破棄選択が出る")
    settle(s, "052-1-onstage")
    assert(s.players.p2.trashCards.length >= 1, "手札を破棄してオンステージ")
}
{
    // 手札なしではオンステージもできない
    const s = game("052-1-onstage-no", "attack", "p2")
    put(s, "p1", "BSC31-052", 0)
    const me = put(s, "p2", "BSC16-005", 1)
    const effectId = getCard("BSC16-005").effects.find((e) => e.kind === "activated" && e.timing === "attackInstead")!.id
    s.players.p2.hand = []
    assert(act(s, "p2", { type: "activateAbility", instanceId: me.instanceId, effectId }) !== null, "手札が無ければオンステージできない")
}

console.log("=== 052-2 歌マジック配置中BP+3000 ===")
{
    const s = game("052-2", "attack", "p2")
    put(s, "p1", "BSC31-052", 1) // Lv2
    const ally = put(s, "p1", "BSC31-024", 1) // トワイライトゴシック Lv1 BP4000
    const before = effectiveBp(s, "p1", ally)
    put(s, "p1", SONG, 0)
    assert(effectiveBp(s, "p1", ally) === before + 3000, "アタックステップ中、歌マジックがあればBP+3000")
    const s2 = game("052-2-main", "main", "p1")
    put(s2, "p1", "BSC31-052", 1)
    const ally2 = put(s2, "p1", "BSC31-024", 1)
    put(s2, "p1", SONG, 0)
    assert(effectiveBp(s2, "p1", ally2) === before, "メインステップではBP+しない")
}

console.log("=== CP02-1 召喚時ライフ回復とコア除去 ===")
{
    const s = game("CP02-1")
    s.players.p1.life = 3
    const opp = put(s, "p2", "BS03-068", 5)
    const reserveBefore = s.players.p2.reserve
    summon(s, "p1", "BSC31-CP02", "CP02召喚")
    assert(s.players.p1.life === 4, "ライフ3以下ならボイドからコア1個をライフへ")
    assert(opp.cores === 3 && s.players.p2.reserve === reserveBefore + 2, "相手スピリットのコア2個をリザーブへ")
}
{
    const s = game("CP02-1-life4")
    s.players.p1.life = 4
    const opp = put(s, "p2", "BS03-068", 5)
    summon(s, "p1", "BSC31-CP02", "CP02召喚（ライフ4）")
    assert(s.players.p1.life === 4 && opp.cores === 5, "ライフ4以上では発揮しない")
}

console.log("=== CP02-2 トラッシュのコアで残る ===")
{
    const s = game("CP02-2")
    const me = put(s, "p1", "BSC31-CP02", 2) // Lv2
    s.players.p1.trashCores = 1
    const reserveBefore = s.players.p1.reserve
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    settle(s, "CP02-2")
    assert(onField(s, "p1", me) && me.cores === 2, "同じ状態でフィールドに残る")
    assert(s.players.p1.trashCores === 0 && s.players.p1.reserve === reserveBefore + 1, "トラッシュのコア1個をリザーブへ")
}
{
    const s = game("CP02-2-none")
    const me = put(s, "p1", "BSC31-CP02", 2)
    s.players.p1.trashCores = 0
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    settle(s, "CP02-2-none")
    assert(!onField(s, "p1", me), "トラッシュにコアが無ければ残れない")
}
{
    // ソウルコアを含む選択（対話）
    const s = game("CP02-2-soul", "main", "p1", true)
    enableSoulCore(s, { zone: "trash" })
    const me = put(s, "p1", "BSC31-CP02", 2)
    // トラッシュ：通常1＋ソウルコア1
    s.players.p1.trashCores = 2
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    settle(s, "CP02-2-soul")
    assert(onField(s, "p1", me), "ソウルコアを含むトラッシュのコアでも残れる")
}

console.log("=== CP04 煌臨と煌臨元召喚 ===")
{
    const s = game("CP04-kourin", "attack", "p1", true)
    enableSoulCore(s)
    const host = put(s, "p1", PRIV, 1) // 詩姫
    attack(s, "p1", host, "ホストでアタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.hand = ["BSC31-CP04"]
    ok(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), "詩姫に煌臨")
    settle(s, "CP04-kourin")
    assert(hasCard(s, "p1", "BSC31-CP04"), "煌臨できた")
    const origin = s.players.p1.field.spirits.find((x) => x.cardId === PRIV)
    assert(origin !== undefined && origin.isRested === true, "煌臨元が疲労状態で召喚される")
}
{
    const s = game("CP04-kourin-no", "attack", "p1")
    enableSoulCore(s)
    const host = put(s, "p1", VAN, 1) // 詩姫でない
    attack(s, "p1", host, "ホストでアタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.hand = ["BSC31-CP04"]
    assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "詩姫でなければ煌臨できない")
}

console.log("=== CP04-4 詩姫体数（ライフ保護・手札使用禁止） ===")
{
    const s = game("CP04-4-six", "attack", "p2")
    put(s, "p1", "BSC31-CP04", 2) // Lv2・詩姫（2体として数える）
    for (let i = 0; i < 4; i++) put(s, "p1", PRIV, 1)
    // CP04(2)＋4体＝6体相当
    assert(handCardBanned(s, "p2", VAN) !== null, "詩姫6体相当で相手は手札のカードを使用できない")
    const s5 = game("CP04-4-five", "attack", "p2")
    put(s5, "p1", "BSC31-CP04", 2)
    for (let i = 0; i < 3; i++) put(s5, "p1", PRIV, 1)
    assert(handCardBanned(s5, "p2", VAN) === null, "5体相当では手札を使える")
    const sOwn = game("CP04-4-own", "attack", "p1")
    put(sOwn, "p1", "BSC31-CP04", 2)
    for (let i = 0; i < 4; i++) put(sOwn, "p1", PRIV, 1)
    assert(handCardBanned(sOwn, "p2", VAN) === null, "自分のターンでは手札禁止は働かない")
}

console.log("=== X03-1 手札とトラッシュの両方にあれば、どちらから召喚するかを選ぶ ===")
for (const [pick, handLeft, trashLeft] of [["手札から召喚する", 0, 1], ["トラッシュから召喚する", 1, 0], [undefined, 1, 1]] as const) {
    const s = game(`X03-1-both-${String(pick)}`, "main", "p1", true)
    s.players.p1.hand = [SONG, "BSC31-X03"]
    s.players.p1.trashCards = ["BSC31-X03"]
    s.players.p1.reserve = 10
    resolveAction(s, "p1", put(s, "p1", VAN, 1), { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic", typeTag: "歌" } })
    if (s.pendingChoice?.kind === "card") act(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices![0]! })
    assert(s.pendingChoice?.optionCards?.map((c) => c?.zone).join() === "hand,trash", "手札とトラッシュの2枚から選べる")
    act(s, "p1", { type: "resolveChoice", ...(pick !== undefined ? { option: pick } : {}) })
    settle(s, "X03-1-both")
    const count = (ids: string[]): number => ids.filter((id) => id === "BSC31-X03").length
    assert(count(s.players.p1.hand) === handLeft && count(s.players.p1.trashCards) === trashLeft, `${pick ?? "断る"}：手札${String(handLeft)}枚・トラッシュ${String(trashLeft)}枚が残る`)
}

console.log("=== X03-1 歌マジック配置で無償召喚 ===")
{
    const s = game("X03-1-hand", "main", "p1", true)
    s.players.p1.hand = ["BSC31-X03"]
    const src = put(s, "p1", VAN, 1)
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic", typeTag: "歌" } })
    // 手札に歌が無いので、まず歌を手札へ
    assert(!hasCard(s, "p1", "BSC31-X03"), "前提：歌を置いていない")
    s.players.p1.hand = [SONG, "BSC31-X03"]
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic", typeTag: "歌" } })
    settle(s, "X03-1-hand")
    assert(hasCard(s, "p1", "BSC31-X03"), "歌マジックを置いたとき手札から無償召喚できる")
}
{
    const s = game("X03-1-trash")
    s.players.p1.trashCards = ["BSC31-X03"]
    s.players.p1.hand = [SONG]
    const src = put(s, "p1", VAN, 1)
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic", typeTag: "歌" } })
    settle(s, "X03-1-trash")
    assert(hasCard(s, "p1", "BSC31-X03"), "トラッシュからも無償召喚できる")
}
{
    // 歌でないマジック配置では出ない／同名複数でも1枚だけ
    const s = game("X03-1-none")
    s.players.p1.hand = ["BSC31-X03", "BSC31-X03"]
    s.players.p1.trashCards = ["BSC31-X03"]
    const src = put(s, "p1", VAN, 1)
    s.players.p1.hand = ["BS02-104", ...s.players.p1.hand]
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic" } })
    settle(s, "X03-1-none")
    assert(!hasCard(s, "p1", "BSC31-X03"), "歌でないマジック配置では出ない")
    s.players.p1.hand = [SONG, ...s.players.p1.hand]
    resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "fieldMagic", count: 1, pick: { cardType: "magic", typeTag: "歌" } })
    settle(s, "X03-1-unique")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === "BSC31-X03").length === 1, "同名複数でも1枚だけ召喚される")
}

console.log("=== X03-2/3 破壊 ===")
{
    const s = game("X03-2")
    const host = put(s, "p2", VAN, 3) // BP4000
    // ブレイヴを合体させてBPを上げる（BP+が消えれば7000以下）
    const braveId = "BS01-132"
    try {
        attachBrave(s, "p2", host, createInstance(braveId, s.turn - 1, 0))
    } catch {
        // 合体できない補助カードなら前提を落とす
        assert(false, `前提：${braveId} を合体できる`)
    }
    refreshLevelAsOverrides(s)
    summon(s, "p1", "BSC31-X03", "X03召喚")
    assert(!onField(s, "p2", host), "ブレイヴ破壊後、BP7000以下のホストも破壊できる")
}
{
    const s = game("X03-3", "attack")
    const me = put(s, "p1", "BSC31-X03", 3) // Lv3
    const rested = put(s, "p2", VAN, 1, true)
    const refreshed = put(s, "p2", "BS03-068", 5, false)
    attack(s, "p1", me, "X03でアタック")
    assert(!onField(s, "p2", rested), "疲労状態の相手スピリット1体を破壊")
    assert(onField(s, "p2", refreshed), "回復状態は破壊しない")
}

console.log("すべてのチェックに合格しました 🎉（part1972）")
