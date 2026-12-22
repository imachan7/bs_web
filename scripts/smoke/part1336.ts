// smoke パート1336（BSC18-u01：新部品 N1【マイユニット】＝pay のコスト lineUp と「【マイユニット】で並べたとき」。issue #1043）
import {
    act,
    answerPayConfirm,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    endTurn,
    getCard,
    lockedFor,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { exhaustSpirit } from "../../server/src/logic/state/exhaust"
import { CARD_DB } from "../../server/src/logic/GameState"

const RAN = "BSC18-001" // ［オレンジスマイル］ラン・ブレイセア（マイユニット：1・Lv1/Lv2）
const RABBY = "BSC18-002" // ［グリーンバンビーナ］ラビィ・ダーリン（マイユニット：1）
const SAYA = "BSC18-003" // ［グレーエンジェル］サヤ・シャイン（ブロック時のマイユニット：1）
const LAURA = "BSC18-005" // ［パープルタイガー］ローラ・ビャクラン（マイユニット：1）
const POLON = "BSC18-006" // ポロン・サジータ（並べられたとき指定アタック）
const LEONA = "BSC18-014" // レオナ・ライクブーム（並べられたときドロー）
const LEONA_LION = "BSC18-015" // ［はにかみライオン］レオナ・ライクブーム（マイユニット：2）
const WENDY = "BSC18-016" // ウェンディ・ケイト（Lv2 で並べられたとき強制ブロック。Lv1 は効果なしの詩姫として使う）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const HADES = "BS01-031" // デス・ハーデス（紫・コスト3・BP4000・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RAN).name === "［オレンジスマイル］ラン・ブレイセア" && (getCard(RAN).team ?? []).includes("シャイニーハーツ"), "RANはシャイニーハーツのラン・ブレイセア")
    assert(getCard(LEONA_LION).name === "［はにかみライオン］レオナ・ライクブーム" && (getCard(LEONA_LION).team ?? []).includes("プリティアニマルズ"), "LEONA_LIONはプリティアニマルズ")
    assert(getCard(WENDY).family.includes("詩姫") && getCard(LEONA).family.includes("詩姫"), "WENDY・LEONAは詩姫")
    assert(getCard(VANILLA).effect === "" && getCard(HADES).effect === "" && getCard(HADES).levels[0]!.bp === 4000, "VANILLA・HADESはバニラ（HADESはBP4000）")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const order = (s: GameState, pid: PlayerId): string[] => s.players[pid].field.spirits.map((sp) => sp.instanceId)
const attack = (s: GameState, inst: CardInstance): void => {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, `${getCard(inst.cardId).name}でアタック`)
}

console.log("=== BSC18-001-2 Lv1 アタック時、回復状態の詩姫を右隣に並べ、BP3000以下の相手を破壊 ===")
{
    const s = game("ran-move")
    const partner = put(s, "p1", WENDY) // 左に置いておく
    const ran = put(s, "p1", RAN)
    const other = put(s, "p1", VANILLA)
    const target = put(s, "p2", VANILLA)
    attack(s, ran)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId), "BP1000の相手が破壊された")
    assert(JSON.stringify(order(s, "p1")) === JSON.stringify([ran.instanceId, partner.instanceId, other.instanceId]), "並べた詩姫はラン・ブレイセアの右隣に移る")
    assert(!partner.isRested, "並べたスピリットは回復状態のまま")
}
console.log("=== BSC18-001-2 回復状態の詩姫がいない／詩姫でない／破壊できる相手がいないときは並べない ===")
{
    const s = game("ran-rested")
    const partner = put(s, "p1", WENDY)
    partner.isRested = true
    const ran = put(s, "p1", RAN)
    put(s, "p1", VANILLA) // 詩姫でない
    const target = put(s, "p2", VANILLA)
    const before = order(s, "p1")
    attack(s, ran)
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId), "相手は破壊されない")
    assert(JSON.stringify(order(s, "p1")) === JSON.stringify(before), "並び順は変わらない")

    const s2 = game("ran-bp4000")
    const p2 = put(s2, "p1", WENDY)
    const ran2 = put(s2, "p1", RAN)
    const big = put(s2, "p2", HADES)
    attack(s2, ran2)
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === big.instanceId), "BP4000の相手は破壊されない")
    assert(JSON.stringify(order(s2, "p1")) === JSON.stringify([p2.instanceId, ran2.instanceId]), "B を解決できないので並べない")
}
console.log("=== BSC18-001-3 Lv2：ラビィ・ダーリンを並べたら相手のアルティメットからブロックされない（別名では起きない） ===")
{
    const s = game("ran-rabby")
    const ran = put(s, "p1", RAN, 3) // Lv2
    put(s, "p1", RABBY, 1)
    put(s, "p2", VANILLA)
    attack(s, ran)
    assert(timedHas(s, ran, "unblockable"), "ラン・ブレイセアにブロックされない効果が付く")

    const s2 = game("ran-other")
    const ran2 = put(s2, "p1", RAN, 3)
    put(s2, "p1", WENDY)
    put(s2, "p2", VANILLA)
    attack(s2, ran2)
    assert(!timedHas(s2, ran2, "unblockable"), "ラビィ・ダーリン以外を並べたときは付かない")

    const s3 = game("ran-lv1-rabby")
    const ran3 = put(s3, "p1", RAN, 1) // Lv1
    put(s3, "p1", RABBY, 1)
    put(s3, "p2", VANILLA)
    attack(s3, ran3)
    assert(!timedHas(s3, ran3, "unblockable"), "Lv1では付かない")
}
console.log("=== BSC18-002-2・002-3 ラビィ・ダーリン：並べて1枚ドロー、Lv2でラン・ブレイセアを並べたら相手のスピリットからブロックされない ===")
{
    const s = game("rabby-draw")
    const rabby = put(s, "p1", RABBY, 2) // Lv2
    put(s, "p1", RAN, 1)
    const hand = s.players.p1.hand.length
    attack(s, rabby)
    assert(s.players.p1.hand.length === hand + 1, "1枚ドローした")
    assert(timedHas(s, rabby, "unblockable"), "ラン・ブレイセアを並べたのでブロックされない効果が付く")

    const s2 = game("rabby-deck0")
    const partner = put(s2, "p1", RAN, 1) // 左に置いておく
    const rabby2 = put(s2, "p1", RABBY, 2)
    s2.players.p1.deck = []
    attack(s2, rabby2)
    assert(JSON.stringify(order(s2, "p1")) === JSON.stringify([partner.instanceId, rabby2.instanceId]), "デッキ0枚なら並べない（並び順はそのまま）")
    assert(!timedHas(s2, rabby2, "unblockable"), "並べていないので 002-3 も起きない")
}
console.log("=== BSC18-003-3 Lv2 ブロック時、詩姫を並べてこのバトルの間 BP+5000 ===")
{
    const s = game("saya-block")
    endTurn(s) // p2 のターン
    s.players.p2.reserve = 10
    const attacker = put(s, "p2", HADES)
    const saya = put(s, "p1", SAYA, 2) // Lv2 BP5000
    const partner = put(s, "p1", WENDY)
    assert(act(s, "p2", { type: "nextPhase" }) === null, "相手のアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    assert(act(s, "p1", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p1", { type: "block", instanceId: saya.instanceId }) === null, "サヤ・シャインでブロック")
    assert(effectiveBp(s, "p1", saya) === 10000, `ブロック時に BP+5000（実際: ${effectiveBp(s, "p1", saya)}）`)
    assert(JSON.stringify(order(s, "p1")) === JSON.stringify([saya.instanceId, partner.instanceId]), "詩姫は右隣")
}
console.log("=== BSC18-003-2 バースト：召喚し、このターンの間 自分のスピリットすべてが疲労状態でブロックできる ===")
{
    const s = game("saya-burst")
    const later = put(s, "p1", VANILLA)
    const effect = getCard(SAYA).effects.find((e) => e.kind === "burst")!
    resolveAction(s, "p1", null, (effect as { action: Parameters<typeof resolveAction>[3] }).action, undefined, undefined, undefined, SAYA)
    assert(timedHas(s, later, "canBlockWhileRested"), "場の自分のスピリットが疲労状態でブロックできる")
}
console.log("=== BSC18-005-2 並べて相手のスピリット1体をこのターン BP-3000（BP0 でも破壊しない） ===")
{
    const s = game("laura")
    const laura = put(s, "p1", LAURA)
    put(s, "p1", WENDY)
    const target = put(s, "p2", HADES)
    attack(s, laura)
    assert(effectiveBp(s, "p2", target) === 1000, `BP4000→1000（実際: ${effectiveBp(s, "p2", target)}）`)
}
console.log("=== BSC18-005-3 Lv2：詩姫のスピリットのアタック時、相手はバーストを発動できない（Lv1・詩姫でないは除く） ===")
{
    const s = game("laura-grant")
    put(s, "p1", LAURA, 3) // Lv2
    const wendy = put(s, "p1", WENDY)
    attack(s, wendy)
    assert(lockedFor(s, "p2", "burst"), "詩姫のアタックで相手はバーストを発動できない")

    const s2 = game("laura-grant-vanilla")
    put(s2, "p1", LAURA, 3)
    const v = put(s2, "p1", VANILLA)
    attack(s2, v)
    assert(!lockedFor(s2, "p2", "burst"), "詩姫でないスピリットのアタックでは発動できる")

    const s3 = game("laura-grant-lv1")
    put(s3, "p1", LAURA, 1)
    const w3 = put(s3, "p1", WENDY)
    attack(s3, w3)
    assert(!lockedFor(s3, "p2", "burst"), "ローラ・ビャクランが Lv1 なら与えない")
}
console.log("=== BSC18-006-3 Lv2 で並べられたとき、アタッカーが相手のスピリットを指定してアタックできる ===")
{
    const s = game("polon", true)
    const ran = put(s, "p1", RAN, 1)
    const polon = put(s, "p1", POLON, 3) // Lv2
    const big = put(s, "p2", HADES)
    big.isRested = true
    const small = put(s, "p2", VANILLA)
    attack(s, ran)
    answerPayConfirm(s, "p1")
    // 破壊の対象は1体（BP1000）だけなので聞かれない。並べたあとポロンの指定アタック
    const pc = s.pendingChoice
    assert(pc !== null && pc.candidates.includes(big.instanceId), "疲労状態の相手のスピリットを指定できる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: big.instanceId }) === null, "デス・ハーデスを指定")
    answerPayConfirm(s, "p1")
    const pc2 = s.pendingChoice
    if (pc2 !== null && pc2.kind === "option") act(s, "p1", { type: "resolveChoice", option: pc2.options![0]! })
    assert(s.battle?.directed === true && s.battle?.blockerInstanceId === big.instanceId, "指定したスピリットにアタックする")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === small.instanceId), "BP1000の相手を破壊")
    assert(JSON.stringify(order(s, "p1")) === JSON.stringify([ran.instanceId, polon.instanceId]), "ポロンは右隣")

    const s2 = game("polon-lv1", true)
    const ran2 = put(s2, "p1", RAN, 1)
    put(s2, "p1", POLON, 1) // Lv1
    put(s2, "p2", VANILLA)
    attack(s2, ran2)
    answerPayConfirm(s2, "p1")
    assert(s2.pendingChoice === null && s2.battle?.directed !== true, "Lv1 のポロンでは指定アタックは起きない")
}
console.log("=== BSC18-006-2 【オンステージ】：アタックするかわりにデッキの下に戻し、手札の衣装のポロン・サジータを召喚して1枚ドロー ===")
{
    // 召喚先の［クリムゾンシューター］ポロン・サジータ（BSC18-X01・衣装）は別ユニットで入るので、名前と系統だけ合わせた代役を使う
    const COSTUME = "TEST-BSC18-POLON-COSTUME"
    CARD_DB.set(COSTUME, { ...getCard(POLON), cardId: COSTUME, name: "［テスト］ポロン・サジータ", family: ["詩姫", "衣装"], effects: [] })
    const s = game("polon-onstage")
    s.phase = "attack"
    const me = put(s, "p1", POLON, 1)
    s.players.p1.hand = [COSTUME]
    const deck = s.players.p1.deck.length
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC18-006-e1" }) === null, "アタックステップで使える")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === COSTUME) && !s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "衣装のポロン・サジータが召喚され、このスピリットは場を離れた")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === POLON && s.players.p1.deck.length === deck, "デッキの一番下に戻り、1枚ドローした")
    assert(s.players.p1.hand.length === 1, "手札は引いた1枚")

    const s2 = game("polon-onstage-no")
    s2.phase = "attack"
    const me2 = put(s2, "p1", POLON, 1)
    s2.players.p1.hand = [POLON] // 私服のポロン・サジータ
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC18-006-e1" }) !== null, "衣装でないポロン・サジータしかないので使えない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === me2.instanceId), "デッキの下に戻っていない")
}
console.log("=== BSC18-014-2 並べられたとき1枚ドロー（並べなければ引かない） ===")
{
    const s = game("leona")
    const ran = put(s, "p1", RAN)
    put(s, "p1", LEONA)
    put(s, "p2", VANILLA)
    const hand = s.players.p1.hand.length
    attack(s, ran)
    assert(s.players.p1.hand.length === hand + 1, "並べられたレオナで1枚ドロー")

    const s2 = game("leona-none")
    const ran2 = put(s2, "p1", RAN)
    put(s2, "p1", LEONA)
    put(s2, "p2", HADES) // 破壊できる相手がいないので並べない
    const hand2 = s2.players.p1.hand.length
    attack(s2, ran2)
    assert(s2.players.p1.hand.length === hand2, "並べなければ引かない")

    const s3 = game("leona-other")
    const wendy = put(s3, "p1", WENDY) // 候補の先頭（自動ではこちらを並べる）
    put(s3, "p1", LEONA)
    const ran3 = put(s3, "p1", RAN)
    put(s3, "p2", VANILLA)
    const hand3 = s3.players.p1.hand.length
    attack(s3, ran3)
    assert(order(s3, "p1").indexOf(wendy.instanceId) === order(s3, "p1").indexOf(ran3.instanceId) + 1, "ウェンディを並べた")
    assert(s3.players.p1.hand.length === hand3, "並べられていないレオナでは引かない")
}
console.log("=== BSC18-015-2 両隣に2体：どちらを左右にするか選ぶ。オープンしたプリティアニマルズのスピリットは召喚できる ===")
{
    const s = game("lion-both", true)
    const a = put(s, "p1", WENDY)
    const lion = put(s, "p1", LEONA_LION)
    const b = put(s, "p1", WENDY)
    const c = put(s, "p1", WENDY)
    s.players.p1.deck = [LEONA, ...Array.from({ length: 10 }, () => VANILLA)]
    attack(s, lion)
    answerPayConfirm(s, "p1")
    const pc = s.pendingChoice
    assert(pc !== null && pc.prompt.includes("左隣") && pc.candidates.length === 3, "先に左隣を選ぶ（候補3体）")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: c.instanceId }) === null, "左隣に c")
    const pc2 = s.pendingChoice
    assert(pc2 !== null && pc2.prompt.includes("右隣") && pc2.candidates.length === 2 && !pc2.candidates.includes(c.instanceId), "次に右隣を選ぶ（選んだ c は候補にない）")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: a.instanceId }) === null, "右隣に a")
    assert(JSON.stringify(order(s, "p1").slice(0, 3)) === JSON.stringify([c.instanceId, lion.instanceId, a.instanceId]), "c・はにかみライオン・a の順に並ぶ")
    assert(order(s, "p1").includes(b.instanceId), "選ばなかった b は場に残る")
    // オープンしたレオナ（プリティアニマルズのスピリット）を召喚する
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        const p = s.pendingChoice
        const err = p.kind === "option"
            ? act(s, "p1", { type: "resolveChoice", option: p.options!.find((o) => o.includes("召喚") || o.startsWith("コア")) ?? p.options![0]! })
            : p.kind === "card"
              ? act(s, "p1", { type: "resolveChoice", cardIndex: p.cardIndices![0]! })
              : act(s, "p1", { type: "resolveChoice", instanceId: p.candidates[0]! })
        assert(err === null, `オープン後の選択に答える（${p.prompt}）`)
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === LEONA), "オープンしたレオナを召喚した")
}
console.log("=== BSC18-015-2 オープンしたのがプリティアニマルズでなければデッキの下。回復状態の詩姫が1体だけなら使えない ===")
{
    const s = game("lion-bottom")
    put(s, "p1", WENDY)
    const lion = put(s, "p1", LEONA_LION)
    put(s, "p1", WENDY)
    s.players.p1.deck = [HADES, ...Array.from({ length: 5 }, () => VANILLA)]
    attack(s, lion)
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === HADES && s.players.p1.deck[0] !== HADES, "デス・ハーデスはデッキの下へ")

    const s2 = game("lion-one")
    const only = put(s2, "p1", WENDY)
    const lion2 = put(s2, "p1", LEONA_LION)
    s2.players.p1.deck = [LEONA, ...Array.from({ length: 5 }, () => VANILLA)]
    attack(s2, lion2)
    assert(s2.players.p1.deck[0] === LEONA, "詩姫1体ではオープンしない")
    assert(JSON.stringify(order(s2, "p1")) === JSON.stringify([only.instanceId, lion2.instanceId]), "並び順も変わらない")
}
console.log("=== BSC18-015-3 Lv3：ほかのプリティアニマルズのコスト6以上の自分のスピリットが疲労したら回復 ===")
{
    const s = game("lion-refresh")
    const lion = put(s, "p1", LEONA_LION, 4) // Lv3
    lion.isRested = true
    const other = put(s, "p1", LEONA_LION, 1)
    other.tempAlsoCosts = [6] // コスト6としても扱う（付与コスト）
    exhaustSpirit(s, "p1", other, { kind: "declaration", actorPid: "p1" })
    assert(!lion.isRested, "コスト6以上のプリティアニマルズが疲労したので回復")

    const s2 = game("lion-refresh-cost5")
    const lion2 = put(s2, "p1", LEONA_LION, 4)
    lion2.isRested = true
    const other2 = put(s2, "p1", LEONA_LION, 1) // コスト5
    exhaustSpirit(s2, "p1", other2, { kind: "declaration", actorPid: "p1" })
    assert(lion2.isRested, "コスト5では回復しない")

    const s3 = game("lion-refresh-lv2")
    const lion3 = put(s3, "p1", LEONA_LION, 3) // Lv2
    lion3.isRested = true
    const other3 = put(s3, "p1", LEONA_LION, 1)
    other3.tempAlsoCosts = [6]
    exhaustSpirit(s3, "p1", other3, { kind: "declaration", actorPid: "p1" })
    assert(lion3.isRested, "Lv2 では回復しない")
    refreshSpirit(s3, "p1", lion3)
}
console.log("=== BSC18-016-2 Lv2 で並べられたとき、相手のスピリット/アルティメットは可能ならアタッカーをブロックする ===")
{
    const s = game("wendy")
    const ran = put(s, "p1", RAN)
    put(s, "p1", WENDY, 2) // Lv2
    put(s, "p2", VANILLA)
    attack(s, ran)
    assert(timedHas(s, ran, "opponentMustBlock"), "アタッカーに強制ブロックが付く")

    const s2 = game("wendy-lv1")
    const ran2 = put(s2, "p1", RAN)
    put(s2, "p1", WENDY, 1)
    put(s2, "p2", VANILLA)
    attack(s2, ran2)
    assert(!timedHas(s2, ran2, "opponentMustBlock"), "Lv1 では付かない")
}

console.log("すべてのチェックに合格しました 🎉（part1336）")
