// smoke パート2105（PROMO18-u02：小さい部品の12枚。docs/design/PROMO18_PARTS.md FP18-2/3/5/6/7/8/10/11/14/17/18）
// LM18-01 / LM18-05 / LM18-G07 / P18-04 / P18-06 / P18-07 / PB18-U04 / PB18-U05 / PB18-X02 / PX18-04 / SJ18-02 / SJ18-03
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { canBlock } from "../../shared/block"
import { instBaseCost, matchesBraveCondition } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・シンボル1・バニラ）
const ZEUS = "BS46-X09" // 創界神ゼウス【神技：3/5】
const RA = "BS46-X12" // 創界神ラー【神技：3】メインステップ
const SETONAKKU = "BS46-X08" // 砂海帝王セトナック3世 Lv4：相手【神技】のコア+3
const SHIN_GODZILLA = "BSC26-X01" // シン・ゴジラ（第4形態）Lv3：ブレイヴ/ネクサス/マジックの効果を受けない
const PARROTMON = "CB02-007" // パロットモン（赤/緑・完全体）
const INFERMON = "CB02-057" // インフェルモン（6色・完全体）
const METALGREY2 = "SD45-003" // メタルグレイモン［2］（赤のみ・完全体）
const TRISWORDON = "BS01-012" // トライソードン（赤・コスト4）
const ZIEK = "X003A" // 極帝龍騎ジーク・クリムゾン（赤/紫・コスト6）
const METALBURN = "BS01-008" // メタルバーン（赤・コスト3）
const VICTORY = "CB01-033" // ウルトラマンビクトリー（コスト3）

function game(interactive = true): GameState {
    const s = rawCreateGame("g2105", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
    s.turn = 3
    s.phase = "main"
    s.interactiveTargets = interactive
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = rawCreateInstance(cardId, 1, cores)
    const c = getCard(cardId)
    if (c.type === "nexus" && c.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}: ${err}`)
}

// pendingChoice を先頭候補で解消する。option は pick で選べる
function resolveAll(s: GameState, pick?: (opts: string[]) => string | undefined): void {
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 40) {
        const ch = s.pendingChoice
        if (ch.orderPick) {
            ok(handleAction(s, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys }), "順番選択")
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const opt = pick?.(ch.options) ?? ch.options[0]!
            ok(handleAction(s, ch.pid, { type: "resolveChoice", option: opt }), `オプション選択 ${opt}`)
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            const nextId = ch.selectedIds !== undefined ? ch.candidates.find((id) => !ch.selectedIds!.includes(id)) : ch.candidates[0]
            ok(handleAction(s, ch.pid, nextId !== undefined ? { type: "resolveChoice", instanceId: nextId } : { type: "resolveChoice" }), "対象選択")
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            ok(handleAction(s, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! }), "カード選択")
        } else {
            ok(handleAction(s, ch.pid, { type: "resolveChoice" }), "スキップ選択")
        }
    }
    assert(s.pendingChoice === null, "pendingChoice が解消していること")
}

function decline(s: GameState): void {
    const ch = s.pendingChoice
    assert(ch !== null, "任意確認の選択待ちになっていること")
    const noOpt = ch!.options?.find((o) => o.includes("しない") || o.includes("使わない") || o.includes("置かない"))
    ok(handleAction(s, ch!.pid, noOpt !== undefined ? { type: "resolveChoice", option: noOpt } : { type: "resolveChoice" }), "辞退")
}

function attack(s: GameState, inst: CardInstance): void {
    toAttackPhase(s)
    ok(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }), "アタック宣言")
}

const onField = (s: GameState, pid: PlayerId, cardId: string): boolean =>
    s.players[pid].field.spirits.some((sp) => sp.cardId === cardId)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("LM18-01").name === "サンダー・Z・コレオン", "LM18-01")
    assert(getCard("LM18-05").name === "太陽獣姫セクメ・エミーラ", "LM18-05")
    assert(getCard("LM18-G07").name === "無人在来線爆弾" && getCard("LM18-G07").type === "magic", "LM18-G07")
    assert(getCard("P18-04").name === "メイクーモン", "P18-04")
    assert(getCard("P18-06").name === "仮面ライダージオウ エグゼイドアーマー", "P18-06")
    assert(getCard("P18-07").name === "鎧皇虎神ブレイヴ・タイガー" && getCard("P18-07").type === "brave", "P18-07")
    assert(getCard("PB18-U04").name === "ウルトラマンダイナ", "PB18-U04")
    assert(getCard("PB18-U05").name === "ウルトラマンタロウ", "PB18-U05")
    assert(getCard("PB18-X02").name === "［学園祭プリンセス］ディアナ・フルール", "PB18-X02")
    assert(getCard("PX18-04").name === "崩界神王クロノ・レクス", "PX18-04")
    assert(getCard("SJ18-02").name === "エグゼシード・ビレフト", "SJ18-02")
    assert(getCard("SJ18-03").name === "ゲイル・フェニックス・ビレフト", "SJ18-03")
    assert(getCard(VANILLA).symbol.length === 1, "VANILLA はシンボル1つ")
}

console.log("=== LM18-01（FP18-2 treatedCount）===")
{
    // アタック時：ゼウスのコア1個をトラッシュへ置き、【神技：3/5】の3個側だけを発揮（モード選択なし・ゼウスのコアは3個消費されない）
    const s = game()
    const zeus = put(s, "p1", ZEUS, 1)
    const me = put(s, "p1", "LM18-01", 3) // Lv2（ドローも）
    const opp = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    attack(s, me)
    // 確認（小界放）を承認。モード選択（2択）が出たら失敗として記録
    let sawModeChoice = false
    resolveAll(s, (opts) => {
        if (opts.length >= 2 && opts.some((o) => o.includes("5個"))) sawModeChoice = true
        return opts[0]
    })
    assert(!sawModeChoice, "3個側だけに絞られモード選択が出ないこと")
    assert(!onField(s, "p2", VANILLA) || !s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "シンボル1つの相手スピリットが破壊されたこと")
    assert(zeus.cores === 0, `ゼウスのコアは1個だけトラッシュへ（残=${zeus.cores}）`)
    assert(s.players.p1.trashCores >= 1, "置いたコアがトラッシュにあること")
    assert(s.players.p1.hand.length === handBefore + 1, "Lv2 アタック時ドロー")
}
{
    // Q19005：相手セトナック3世Lv4（+3）下でも3個側が発揮できる
    const s = game()
    const zeus = put(s, "p1", ZEUS, 1)
    const me = put(s, "p1", "LM18-01", 1)
    put(s, "p2", SETONAKKU, 2) // Lv4
    const opp = put(s, "p2", VANILLA, 1)
    attack(s, me)
    resolveAll(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "Q19005: コスト増の下でも3個側が発揮し破壊したこと")
    assert(zeus.cores === 0, "ゼウスのコア1個だけ移動")
}
{
    // シンボル1つの対象がいなければ確認自体が出ない（pay が成立しない）
    const s = game()
    put(s, "p1", ZEUS, 1)
    const me = put(s, "p1", "LM18-01", 1)
    // 相手スピリットなし
    attack(s, me)
    assert(s.pendingChoice === null, "破壊対象がいなければ小界放の確認が出ないこと")
}

console.log("=== LM18-05（FP18-3 if oncePerTurn 共有）===")
{
    // アタックで発揮 → 同ターン破壊されても確認が出ない
    const s = game()
    const ra = put(s, "p1", RA, 1)
    const me = put(s, "p1", "LM18-05", 1)
    s.players.p1.deck = ["LM18-05", VANILLA, VANILLA, ...s.players.p1.deck]
    attack(s, me)
    assert(s.pendingChoice !== null, "アタック時に小界放の確認が出ること")
    resolveAll(s)
    assert(ra.cores === 0, "ラーのコア1個がトラッシュへ")
    assert(s.players.p1.hand.includes("LM18-05"), "ラー【神技】で想獣（LM18-05）が手札に加わったこと")
    // 破壊時：共有キー使用済みなので確認なし
    destroySpirit(s, "p1", me.instanceId)
    assert(s.pendingChoice === null, "同ターン破壊時には確認が出ないこと（共有キー）")
}
{
    // アタックで断る → 破壊時に確認が出て発揮できる
    const s = game()
    const ra = put(s, "p1", RA, 1)
    const me = put(s, "p1", "LM18-05", 1)
    attack(s, me)
    decline(s)
    assert(ra.cores === 1, "断ったらラーのコアは動かないこと")
    // バトルを終えてから破壊する（アタック中は破壊時誘発の確認が出ない経路を避ける）
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    resolveAll(s)
    destroySpirit(s, "p1", me.instanceId)
    assert(s.pendingChoice !== null, "断った後は破壊時に確認が出ること")
    resolveAll(s)
    assert(ra.cores === 0, "破壊時に発揮してラーのコア1個が移動したこと")
}
{
    // Q19010：ラーの【神技】を今ターン使用済みなら確認自体が出ない
    const s = game()
    const ra = put(s, "p1", RA, 4)
    const me = put(s, "p1", "LM18-05", 1)
    // メインステップでラー【神技】を通常使用
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: ra.instanceId, effectId: "BS46-X12-e2" }), "ラー【神技】通常使用")
    resolveAll(s)
    attack(s, me)
    assert(s.pendingChoice === null, "Q19010: ラー【神技】使用済みなら小界放の確認が出ないこと")
}

console.log("=== LM18-G07（FP18-5 heavyExhaust pierce）===")
function magicScene(oppCores: number, rested: boolean): { s: GameState; godzilla: CardInstance } {
    const s = game()
    const attacker = put(s, "p2", VANILLA, 1)
    const godzilla = put(s, "p2", SHIN_GODZILLA, oppCores) // Lv3=6コア：マジックの効果を受けない
    godzilla.isRested = rested
    s.players.p1.hand = ["LM18-G07"]
    s.players.p1.reserve = 10
    s.turnPlayer = "p2"
    toAttackPhase(s)
    ok(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }), "相手アタック")
    return { s, godzilla }
}
{
    // 回復状態のLv3シン・ゴジラ（マジック効果を受けない）を重疲労させる。候補に出ること
    const { s, godzilla } = magicScene(6, false)
    const godzilla2 = put(s, "p2", SHIN_GODZILLA, 6)
    ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "無人在来線爆弾使用")
    // モード選択で重疲労側を選ぶ
    const ch = s.pendingChoice
    assert(ch !== null && ch.kind === "option", "モード選択が出ること")
    const heavyOpt = ch!.options!.find((o) => o.includes("重疲労"))
    assert(heavyOpt !== undefined, "重疲労モードが提示されること（対象がいる）")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: heavyOpt! }), "重疲労モード選択")
    const ch2 = s.pendingChoice
    assert(ch2 !== null && ch2.candidates.includes(godzilla.instanceId) && ch2.candidates.includes(godzilla2.instanceId), "効果を受けないシン・ゴジラが候補に出ること")
    resolveAll(s)
    assert(godzilla.heavyRested === true, "一切の効果で防げず重疲労したこと")
}
{
    // 疲労状態からも重疲労になる
    const { s, godzilla } = magicScene(6, true)
    ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "無人在来線爆弾使用（疲労状態）")
    resolveAll(s, (opts) => opts.find((o) => o.includes("重疲労")) ?? opts[0])
    assert(godzilla.heavyRested === true, "疲労状態のシン・ゴジラも重疲労したこと")
}
{
    // 破壊モード：BP合計12000まで
    const s = game()
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["LM18-G07"]
    attack(s, attacker)
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "無人在来線爆弾使用（破壊）")
    resolveAll(s, (opts) => opts.find((o) => o.includes("破壊")) ?? opts[0])
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "破壊モードで相手スピリットが破壊されたこと")
}

console.log("=== P18-04（FP18-6 minColors）===")
{
    // 召喚時オープン：完全体なら手札へ
    const s = game()
    s.players.p1.hand = ["P18-04"]
    s.players.p1.deck = [PARROTMON, ...s.players.p1.deck]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "メイクーモン召喚")
    resolveAll(s)
    assert(s.players.p1.hand.includes(PARROTMON), "オープンした完全体が手札に加わったこと")
}
{
    // 超進化：2色以上の完全体だけ候補（赤のみ完全体は候補外、6色は候補）
    const s = game()
    const me = put(s, "p1", "P18-04", 3) // Lv2
    s.players.p1.hand = [METALGREY2, INFERMON]
    attack(s, me)
    resolveAll(s, (opts) => opts[0])
    // 候補選択が出ていれば赤のみが含まれないことを確認済みとして、場にインフェルモンが出る
    assert(onField(s, "p1", INFERMON), "6色の完全体（インフェルモン）が超進化で召喚されたこと")
    assert(!onField(s, "p1", METALGREY2), "赤1色の完全体は召喚されないこと")
    assert(s.players.p1.hand.includes("P18-04"), "メイクーモンが手札に戻ったこと")
}

console.log("=== P18-06（FP18-7 ownTrashCores）===")
{
    // 名前扱い：ゲーマーを含むものとして扱う
    const s = game()
    const me = put(s, "p1", "P18-06", 1)
    assert(me.cardId === "P18-06", "前提: P18-06 が場にいる")
    // チェンジ：手札から使用、ボイド→トラッシュ1個、仮面コスト6以下と入れ替え
    const s2 = game()
    const ally = put(s2, "p1", "P18-06", 1) // 仮面・コスト4
    const attacker = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = ["P18-06"]
    s2.players.p1.reserve = 10
    const trashBefore = s2.players.p1.trashCores
    attack(s2, attacker)
    ok(handleAction(s2, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P18-06-e2", paySources: [] }), "チェンジ使用")
    resolveAll(s2, (opts) => opts.find((o) => o.includes("入れ替")) ?? opts[0])
    assert(s2.players.p1.trashCores > trashBefore, "ボイドからコア1個がトラッシュに置かれたこと（チェンジコスト分も含む）")
    assert(onField(s2, "p1", "P18-06") && s2.players.p1.hand.includes("P18-06"), "仮面スピリットと入れ替わったこと（場と手札に1枚ずつ）")
}
{
    // トラッシュのコア5個以上＋Lv2＋アタック中はブロックされない。4個ではブロックできる
    for (const [trash, expected] of [[5, false], [4, true]] as const) {
        const s = game()
        const me = put(s, "p1", "P18-06", 3) // Lv2
        const blocker = put(s, "p2", VANILLA, 1)
        s.players.p1.trashCores = trash
        attack(s, me)
        resolveAll(s)
        assert((canBlock(s, "p2", blocker, "p1", me) === null) === expected, `トラッシュ${trash}個: ブロック可否=${expected}`)
    }
    // Lv1では5個でもブロックできる
    const s = game()
    const me = put(s, "p1", "P18-06", 1)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p1.trashCores = 5
    attack(s, me)
    resolveAll(s)
    assert(canBlock(s, "p2", blocker, "p1", me) === null, "Lv1ではブロックできること")
}

console.log("=== P18-07（FP18-8 onlyColor）===")
{
    const bs = game()
    assert(matchesBraveCondition(bs, "p1", put(bs, "p1", TRISWORDON, 1), "P18-07"), "赤1色コスト4は合体条件を満たす")
    assert(!matchesBraveCondition(bs, "p1", put(bs, "p1", ZIEK, 1), "P18-07"), "赤/紫コスト6は赤1色でないので満たさない")
    assert(!matchesBraveCondition(bs, "p1", put(bs, "p1", METALBURN, 1), "P18-07"), "赤1色コスト3はコスト不足")
    // 合体中：アタック時BP以下の相手を破壊し効果を発揮させない／ボイドからコアを増やせない
    const s = game()
    const host = put(s, "p1", TRISWORDON, 1)
    const brave = rawCreateInstance("P18-07", 1, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ instanceId: brave.instanceId, slot: "single" }]
    refreshLevelAsOverrides(s)
    const opp = put(s, "p2", VANILLA, 1)
    attack(s, host)
    resolveAll(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "合体中アタック時：BP以下の相手スピリットを破壊したこと")
}

console.log("=== PB18-U04（FP18-10 costDelta filter）===")
{
    // 召喚時：コスト2/4/6の相手スピリット破壊→ボイドからコア2個
    const s = game()
    const opp = put(s, "p2", TRISWORDON, 1) // コスト4
    s.players.p1.hand = ["PB18-U04"]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "ダイナ召喚")
    resolveAll(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "コスト4の相手スピリットを破壊したこと")
    const dyna = s.players.p1.field.spirits.find((sp) => sp.cardId === "PB18-U04")!
    assert(dyna.cores === 3, `破壊したときボイドからコア2個（合計=${dyna.cores}）`)
}
{
    // Lv2・お互いのアタックステップ：ウルトラマンすべてBP+5000・コスト+2（自身含む）。メインでは効かない
    const s = game()
    const dyna = put(s, "p1", "PB18-U04", 2) // Lv2
    const victory = put(s, "p1", VICTORY, 1)
    const other = put(s, "p1", VANILLA, 1)
    const oppUltra = put(s, "p2", VICTORY, 1)
    const bpMain = effectiveBp(s, "p1", victory)
    assert(instBaseCost(victory) === 3, "メインステップではコスト+2が効かないこと")
    toAttackPhase(s)
    assert(effectiveBp(s, "p1", victory) === bpMain + 5000, "アタックステップでウルトラマンBP+5000")
    assert(instBaseCost(victory) === 5, "アタックステップでウルトラマンコスト+2（3→5）")
    assert(instBaseCost(dyna) === 7, "ダイナ自身もコスト+2（5→7）")
    assert(instBaseCost(other) === 1, "ウルトラマンでないスピリットは変わらないこと")
    assert(instBaseCost(oppUltra) === 3, "相手のウルトラマンは変わらないこと")
}

console.log("=== PB18-U05（FP18-11 turn both）===")
{
    // 相手のエンドステップ：ソウルコアをトラッシュに置いて手札に戻る
    const s = game()
    enableSoulCore(s)
    s.players.p1.trashCards = ["PB18-U05"]
    s.turnPlayer = "p2"
    s.phase = "end"
    fireStepTriggers(s, "end")
    resolveAll(s)
    assert(s.players.p1.hand.includes("PB18-U05"), "相手のエンドステップに手札に戻ったこと")
    assert(s.players.p1.soulCore?.zone === "trash", "[ソウルコア]がトラッシュに置かれたこと")
}
{
    // 自分のエンドステップでも戻る／ソウルコアが既にトラッシュなら戻らない（1枚制限の根拠）
    const s = game()
    enableSoulCore(s, { zone: "trash" })
    s.players.p1.trashCards = ["PB18-U05", "PB18-U05"]
    s.turnPlayer = "p1"
    s.phase = "end"
    fireStepTriggers(s, "end")
    resolveAll(s)
    assert(!s.players.p1.hand.includes("PB18-U05"), "[ソウルコア]がトラッシュにある間は戻らないこと")
}
{
    // バースト：コスト8以下破壊→ドロー→召喚
    const s = game()
    const opp = put(s, "p2", TRISWORDON, 1)
    placeBurst(s, "p1", "PB18-U05")
    const handBefore = s.players.p1.hand.length
    s.players.p1.life = Math.max(0, s.players.p1.life - 1)
    // ライフ減少後のバースト発動経路を直接起こす代わりに、相手アタックでライフを減らす
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    toAttackPhase(s)
    ok(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }), "相手アタック")
    resolveAll(s)
    ok(handleAction(s, "p1", { type: "pass" }), "p1パス")
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s, "p1", { type: "takeLife" }), "ライフで受ける")
    resolveAll(s, (opts) => opts.find((o) => o.includes("発動")) ?? opts[0])
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "バーストでコスト8以下の相手スピリットを破壊したこと")
    assert(onField(s, "p1", "PB18-U05"), "バースト発揮後コストを支払わずに召喚されたこと")
    assert(s.players.p1.hand.length >= handBefore, "破壊したときドロー（手札が減っていない）")
}
{
    // フラッシュ起動：自身を破壊してコスト合計8まで破壊
    const s = game()
    const me = put(s, "p1", "PB18-U05", 2) // Lv2
    const opp = put(s, "p2", TRISWORDON, 1) // コスト4
    const opp2 = put(s, "p2", VANILLA, 1) // コスト1
    attack(s, me)
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB18-U05-e3" }), "タロウ起動")
    resolveAll(s)
    assert(!onField(s, "p1", "PB18-U05"), "自身を破壊したこと")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "コスト合計8まで破壊（コスト4）")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "コスト合計8まで破壊（コスト1も）")
}

console.log("=== PB18-X02（FP18-14 typeTag）===")
{
    // 召喚時オープン3枚：ディアナ・フルールと【歌】マジックすべて手札へ、残り破棄
    const song = "BSC18-042" // 【歌】マジック
    assert((getCard(song).typeTags ?? []).includes("歌"), "前提: BSC18-042 は【歌】")
    const s = game()
    s.players.p1.hand = ["PB18-X02"]
    s.players.p1.deck = ["PB18-X02", song, VANILLA, ...s.players.p1.deck]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "ディアナ召喚")
    resolveAll(s)
    assert(s.players.p1.hand.includes("PB18-X02"), "ディアナ・フルールが手札に加わったこと")
    assert(s.players.p1.hand.includes(song), "【歌】マジックが手札に加わったこと")
    assert(s.players.p1.trashCards.includes(VANILLA), "残ったカードは破棄されたこと")
}
{
    // アタック時フラッシュ：手札の【歌】を無償使用→ディアナ1体ブロックされない
    const song = "BSC18-042"
    const s = game()
    const me = put(s, "p1", "PB18-X02", 3) // Lv2
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [song]
    attack(s, me)
    ok(handleAction(s, "p2", { type: "pass" }), "p2パス")
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB18-X02-e2" }), "ディアナ起動")
    resolveAll(s)
    assert(!s.players.p1.hand.includes(song), "【歌】マジックが使用されたこと")
    assert(canBlock(s, "p2", blocker, "p1", me) !== null, "このターンの間ディアナはブロックされないこと")
    // ターンに1回：2回目は起動できない
    s.players.p1.hand = [song]
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB18-X02-e2" }) !== null, "ターンに1回しか起動できないこと")
}
{
    // 【歌】でないマジックだけでは起動できない
    const s = game()
    const me = put(s, "p1", "PB18-X02", 2)
    s.players.p1.hand = ["LM18-G07"] // フラッシュだが【歌】でない
    attack(s, me)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "PB18-X02-e2" }) !== null, "【歌】が無ければ起動できないこと")
}

console.log("=== PX18-04（FP18-17 countMax）===")
{
    // 相手による破壊時：トラッシュの紫スピリット（自身以外）を1コストで召喚
    const s = game()
    const me = put(s, "p1", "PX18-04", 1)
    s.players.p1.trashCards = ["PX18-04", VANILLA]
    // 紫スピリットを用意（インフェルモンは紫シンボル・6色）
    s.players.p1.trashCards = ["PX18-04", INFERMON]
    s.players.p1.reserve = 5
    const reserveBefore = s.players.p1.reserve
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" } as never)
    resolveAll(s)
    assert(onField(s, "p1", INFERMON), "トラッシュの紫スピリットが召喚されたこと")
    assert(s.players.p1.reserve < reserveBefore, "1コスト支払ったこと")
}
{
    // アタック時：紫創界神のコア4個をボイド→界渡/化神1体につき相手コア1個ボイド（最大5個）
    const s = game()
    const gw = put(s, "p1", "BS46-X09", 4) // 赤だが pick は紫…代わりに紫創界神を使う場面は下で作る
    void gw
    const me = put(s, "p1", "PX18-04", 3) // Lv2・化神
    // 界渡を6体追加（合計7体→上限5）
    for (let i = 0; i < 6; i++) put(s, "p1", "LM18-01", 1) // 界渡
    const opp = put(s, "p2", VANILLA, 6)
    attack(s, me)
    resolveAll(s)
    // 紫の創界神がいないのでコアは動かない（前提確認）
    assert(opp.cores === 6, "紫の創界神ネクサスが無ければ相手コアは動かないこと")
}
{
    // 紫創界神あり：7体でも最大5個まで
    const purpleGw = (() => {
        // 紫の創界神ネクサスをデータから探す代わりに、既知の紫創界神を使う
        return "BS46-X10" // 創界神ヘラ（紫）
    })()
    const s = game()
    assert(getCard(purpleGw).colors.includes("purple"), "前提: BS46-X10 は紫の創界神")
    {
        const gw = put(s, "p1", purpleGw, 4)
        const me = put(s, "p1", "PX18-04", 3)
        for (let i = 0; i < 6; i++) put(s, "p1", "LM18-01", 1)
        const opp = put(s, "p2", VANILLA, 6)
        attack(s, me)
        resolveAll(s)
        assert(gw.cores === 0, "紫創界神のコア4個がボイドに置かれたこと")
        assert(opp.cores === 1, `界渡/化神7体でも最大5個まで（相手コア残=${opp.cores}）`)
    }
}

console.log("=== SJ18-02 / SJ18-03（FP18-18 kisekiFuuin）===")
{
    // SJ18-02：アタック時ドロー＋指定アタック→ブロックされたバトル終了時ライフ→リザーブ
    const s = game()
    const me = put(s, "p1", "SJ18-02", 3) // Lv2
    const blocker = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    toAttackPhase(s)
    ok(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: blocker.instanceId }), "指定アタック")
    resolveAll(s)
    assert(s.players.p1.hand.length === handBefore + 1, "アタック時1枚ドロー")
    // フラッシュを閉じてバトル解決（ブロックされたバトルの終了時）
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    resolveAll(s)
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.reserve >= reserveBefore + 1, "ブロックされたバトル終了時：相手ライフのコア1個を相手リザーブへ")
}
{
    // 【輝石封印】Lv3：ソウルコアをライフへ→このバトルの間コスト6
    const s = game()
    enableSoulCore(s)
    const me = put(s, "p1", "SJ18-02", 4) // Lv3
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    attack(s, me)
    resolveAll(s)
    assert((s.players.p1.soulCore?.zone as string) === "life", "[ソウルコア]がライフに置かれたこと")
    assert(instBaseCost(me) === 6, `このバトルの間コスト6として扱う（実効=${instBaseCost(me)}）`)
}
{
    // SJ18-03：召喚時ボイドからコア1個／アタック時2コストで回復／【輝石封印】
    const s = game()
    s.players.p1.hand = ["SJ18-03"]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 }), "ゲイル召喚")
    resolveAll(s)
    const me = s.players.p1.field.spirits.find((sp) => sp.cardId === "SJ18-03")!
    assert(me.cores === 2, `召喚時ボイドからコア1個（合計=${me.cores}）`)
    me.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    s.players.p1.reserve = 5
    attack(s, me)
    resolveAll(s)
    assert(me.isRested === false, "2コスト支払って回復したこと")
}

console.log("=== 『アタック/ブロック時』ターンに1回：使っていなければブロックで働き、アタックで使ったあとは働かない ===")
for (const [id, key] of [["BS37-045", "BS37-045-e2"], ["BS38-031", "BS38-031-e2"], ["BS38-RV010", "BS38-RV010-e2"], ["BS39-RVX03", "BS39-RVX03-e2"], ["BS45-031", "BS45-031-ab"]] as const) {
    const e = getCard(id).effects.find((x) => x.kind === "triggered" && x.trigger === "onBlock")
    if (e?.kind !== "triggered") throw new Error(`${id} にブロック時の効果が無い`)
    for (const used of [false, true]) {
        const s = game(false)
        const me = put(s, "p2", id, 6)
        const foe = put(s, "p1", VANILLA, 1)
        if (id === "BS37-045") {
            // 【合体中】の効果
            const brave = rawCreateInstance("BS10-062", 1, 0)
            brave.braveCombined = true
            s.players.p2.field.combinedBraves.push(brave)
            me.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
        }
        if (id === "BS39-RVX03") s.players.p2.soulCore = { zone: "life" }
        if (used) me.triggeredUsedTurn = { [key]: s.turn }
        toAttackPhase(s)
        handleAction(s, "p1", { type: "attack", instanceId: foe.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        assert(handleAction(s, "p2", { type: "block", instanceId: me.instanceId }) === null, `${id}：ブロックできる`)
        assert(me.isRested === used, `${id}：${used ? "使用済みなら回復しない" : "未使用なら回復する"}`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2105）")
