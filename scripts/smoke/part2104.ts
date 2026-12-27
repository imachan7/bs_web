// smoke パート2104（CB07-u05：最後の5枚）
// CB07-050 / CB07-056 / CB07-062 / CB07-X03 / CB07-X04
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    enableSoulCore,
    getCard,
    handleAction,
} from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { burstZoneChoiceId, boardResistanceAgainst } from "../../shared/rules"

const GRANI = "CB07-050" // グラニ
const D_ARK = "CB07-056" // ディーアーク
const BLUE_CARD = "CB07-062" // ブルーカード
const BEELZE_BM = "CB07-X03" // ベルゼブモン ブラストモード
const SAINT_GARGO = "CB07-X04" // セントガルゴモン

// 補助カード
const GUILMON = "CB07-001" // 赤・成長期 コスト3 Lv1BP3000
const GROWMON = "CB07-004" // 赤・成熟期 コスト4 Lv1BP4000
const MIHIRAMON = "CB07-005" // 赤・完全体 コスト5 Lv1BP5000
const ZHUQIAOMON = "CB07-008" // 赤・究極体 コスト8 煌臨：完全体
const VANILLA = "BS01-002" // 赤・コスト1 Lv1BP1000
const BIG_SP = "BS01-024" // 赤・コスト6 Lv1BP5000
const HUGE_SP = "BS01-X01" // 赤・コスト6 Lv1BP4000 / Lv3BP9000
const ULT_LOW = "BS24-009" // アルティメット

function createGame() {
    const s = rawCreateGame("g2104", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
    s.turn = 2
    s.phase = "main"
    s.interactiveTargets = true
    return s
}

function inst(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function resolveAll(state: ReturnType<typeof createGame>, pickOption?: (opts: string[]) => string) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 25) {
        const ch = state.pendingChoice
        if (ch.orderPick) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys })
            assert(err === null, `順番選択が通ること: ${err}`)
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const opt = pickOption ? pickOption(ch.options) : ch.options[0]!
            const err = handleAction(state, ch.pid, { type: "resolveChoice", option: opt })
            assert(err === null, `オプション選択が通ること: ${err}`)
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            if (ch.selectedIds !== undefined) {
                const nextId = ch.candidates.find((id) => !ch.selectedIds!.includes(id))
                const err = nextId !== undefined
                    ? handleAction(state, ch.pid, { type: "resolveChoice", instanceId: nextId })
                    : handleAction(state, ch.pid, { type: "resolveChoice" })
                assert(err === null, `複数対象選択が通ること: ${err}`)
            } else {
                const err = handleAction(state, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
                assert(err === null, `対象選択が通ること: ${err}`)
            }
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! })
            assert(err === null, `カード選択が通ること: ${err}`)
        } else {
            assert(false, `想定外の pendingChoice: ${ch.kind}`)
            break
        }
        guard++
    }
}

// ============================================================
// 1. CB07-056 ディーアーク（FCB07-1【カードスラッシュ】）
// ============================================================
{
    // #1: 成長期召喚で1ドロー、同名2枚目が場にあってもターンに1回のみ（onceScope:"name"）
    const s = createGame()
    s.players.p1.field.nexuses.push(inst(D_ARK, 0), inst(D_ARK, 0))
    s.players.p1.reserve = 10
    s.players.p1.hand = [GUILMON, GROWMON]
    const deckBefore = s.players.p1.deck.length

    const err1 = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err1 === null, `ギルモン召喚が通ること: ${err1}`)
    // ギルモン召喚時は辞退し、ディーアークのドローを選ぶ
    while (s.pendingChoice !== null) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.prompt.includes("ギルモン")) {
            const noOpt = ch.options!.find((o) => o.includes("しない") || o.includes("いいえ"))!
            assert(handleAction(s, ch.pid, { type: "resolveChoice", option: noOpt }) === null, "ギルモン任意辞退")
        } else {
            resolveAll(s)
            break
        }
    }
    assert(s.players.p1.deck.length === deckBefore - 1, "ディーアークで1枚ドロー（同名2枚目がいても1回のみ）")

    // 同じターンにもう1体成熟期を召喚しても同名ターン1回のためドローしない
    const idxGrow = s.players.p1.hand.indexOf(GROWMON)
    const err2 = handleAction(s, "p1", { type: "summon", handIndex: idxGrow, cores: 1 })
    assert(err2 === null, `グラウモン召喚が通ること: ${err2}`)
    assert(s.pendingChoice === null, "同名ターン1回使用済みのためドロー確認が出ない")
    assert(s.players.p1.deck.length === deckBefore - 1, "2体目召喚ではドローしない")
    console.log("  ✓ CB07-056 #1 召喚時ドロー・同名ターン1回制限")
}

{
    // #1b: 煌臨でもドローが発火すること
    const s = createGame()
    enableSoulCore(s)
    s.players.p1.field.nexuses.push(inst(D_ARK, 0))
    const host = inst(MIHIRAMON, 1)
    const att = inst(VANILLA, 1)
    s.players.p1.field.spirits.push(host, att)
    s.players.p1.hand = [ZHUQIAOMON]
    const deckBefore = s.players.p1.deck.length
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→自分フラッシュ")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `煌臨が通ること: ${err}`)
    while (s.pendingChoice !== null) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.prompt.includes("スーツェーモン")) {
            const noOpt = ch.options!.find((o) => o.includes("しない") || o.includes("いいえ"))!
            assert(handleAction(s, ch.pid, { type: "resolveChoice", option: noOpt }) === null, "スーツェーモン煌臨時辞退")
        } else if (ch.kind === "option" && ch.options?.some((o) => o.includes("ディーアーク"))) {
            const dOpt = ch.options.find((o) => o.includes("ディーアーク"))!
            assert(handleAction(s, ch.pid, { type: "resolveChoice", option: dOpt }) === null, "ディーアーク選択")
        } else {
            resolveAll(s)
            break
        }
    }
    assert(s.players.p1.deck.length === deckBefore - 1, "煌臨でもディーアークで1ドロー")
    console.log("  ✓ CB07-056 #1b 煌臨時ドロー")
}

{
    // #2【カードスラッシュ】：Lv2フラッシュで手札の成長期/成熟期等を破棄→印刷Lv1BP以下の相手スピリットを破壊。何度でも使える
    const s = createGame()
    const dark = inst(D_ARK, 2) // Lv2
    s.players.p1.field.nexuses.push(dark)
    const att = inst(VANILLA, 1)
    s.players.p1.field.spirits.push(att)
    // 手札にギルモン（Lv1BP3000）とグラウモン（Lv1BP4000）
    s.players.p1.hand = [GUILMON, GROWMON]
    // 相手の場に BP1000（破壊可）と BP6000（Lv2・破壊不可）
    const oppLow = inst(VANILLA, 1) // BP1000
    const oppHigh = inst(BIG_SP, 3) // Lv2 BP6000
    s.players.p2.field.spirits.push(oppLow, oppHigh)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→自分フラッシュ")

    // 1回目：ギルモン（Lv1BP3000）を破棄 → oppLow(BP1000) のみ候補になり破壊される
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: dark.instanceId, effectId: "CB07-056-e2" })
    assert(err1 === null, `カードスラッシュ1回目が通ること: ${err1}`)
    assert(s.pendingChoice?.kind === "card", "破棄する手札の選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "ギルモンを破棄")
    // oppLow のみ BP3000 以下なので自動または1択破壊
    resolveAll(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "BP1000の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "BP5000の相手スピリットは破壊されない")
    assert(s.players.p1.trashCards.includes(GUILMON), "ギルモンがトラッシュに置かれた")

    // 2回目：ターン1回制限なし＆破壊対象がいなくても使用可能（グラウモン Lv1BP4000 を破棄→BP5000は破壊されず）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→自分フラッシュ2回目")
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: dark.instanceId, effectId: "CB07-056-e2" })
    assert(err2 === null, `カードスラッシュ2回目が通ること: ${err2}`)
    resolveAll(s)
    assert(s.players.p1.trashCards.includes(GROWMON), "2回目でグラウモンが破棄された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "BP5000はLv1BP4000超のため破壊されない")

    // 3回目：手札に当てはまるカードが無いとき（バニラのみ）でも使用可能（空打ちで手番が相手フラッシュへ移る）
    s.players.p1.hand = [VANILLA]
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→自分フラッシュ3回目")
    const err3 = handleAction(s, "p1", { type: "activateAbility", instanceId: dark.instanceId, effectId: "CB07-056-e2" })
    assert(err3 === null, `手札に当てはまるカードが無くてもカードスラッシュが使えること: ${err3}`)
    resolveAll(s)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "対象外のバニラは破棄されない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "破棄が無いため破壊も起きない")
    console.log("  ✓ CB07-056 #2【カードスラッシュ】複数回使用・Lv1BP判定・破壊対象なし／手札該当なしでも使用可")
}

{
    // #2 動かない場面：Lv1では【カードスラッシュ】が使えない
    const s = createGame()
    const dark = inst(D_ARK, 0) // Lv1
    s.players.p1.field.nexuses.push(dark)
    const att = inst(VANILLA, 1)
    s.players.p1.field.spirits.push(att)
    s.players.p1.hand = [GUILMON]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: dark.instanceId, effectId: "CB07-056-e2" })
    assert(err !== null, "Lv1ではカードスラッシュが使えないこと")
    console.log("  ✓ CB07-056 #2 動かない場面（Lv1不可）")
}

// ============================================================
// 2. CB07-062 ブルーカード（FCB07-15）
// ============================================================
{
    // 動く場面：赤の成熟期（グラウモン）オープン＋赤の自スピリットあり → デッキ下に戻して1コスト召喚、残りはデッキ下
    const s = createGame()
    const ownRed = inst(VANILLA, 2)
    s.players.p1.field.spirits.push(ownRed)
    s.players.p1.reserve = 10
    s.players.p1.hand = [BLUE_CARD]
    // デッキ上4枚：グラウモン（赤・成熟期）＋バニラ3枚
    s.players.p1.deck = [GROWMON, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ブルーカード使用が通ること: ${err}`)
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GROWMON), "オープンしたグラウモンが召喚された")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownRed.instanceId), "コストにした赤スピリットがデッキ下へ戻った")
    assert((s.revealedCards?.cardIds.length ?? 0) === 0, "オープン領域が空になった")
    console.log("  ✓ CB07-062 動く場面（完全色一致の自スピリットを戻して1コスト召喚）")
}

{
    // 動かない場面（Q26286）：2色（白/青）の究極体（CB07-X05 ジャスティモン）オープン時、白単色の自スピリットでは色が完全一致せず召喚できない
    const JUSTIMON = "CB07-X05" // 白/青 究極体
    const WHITE_SP = "CB07-021" // 白単色
    const s = createGame()
    const ownWhite = inst(WHITE_SP, 2)
    s.players.p1.field.spirits.push(ownWhite)
    s.players.p1.reserve = 10
    s.players.p1.hand = [BLUE_CARD]
    s.players.p1.deck = [JUSTIMON, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ブルーカード使用（色不一致）が通ること: ${err}`)
    resolveAll(s)
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === JUSTIMON), "白単色では白/青のジャスティモンを召喚できない（Q26286）")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownWhite.instanceId), "白単色スピリットは戻らない")
    console.log("  ✓ CB07-062 動かない場面（Q26286：多色カードに単色スピリットは不可）")
}

{
    // 動く場面（Q26286）：白/青の2色スピリットが場にあれば、白/青のジャスティモンを完全色一致で戻して召喚できる
    const JUSTIMON = "CB07-X05" // 白/青 究極体
    const s = createGame()
    const ownWB = inst(JUSTIMON, 2)
    s.players.p1.field.spirits.push(ownWB)
    s.players.p1.reserve = 10
    s.players.p1.hand = [BLUE_CARD]
    s.players.p1.deck = [JUSTIMON, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ブルーカード使用（2色完全一致）が通ること: ${err}`)
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === JUSTIMON && x.instanceId !== ownWB.instanceId), "白/青同士の完全色一致で新しいジャスティモンが召喚された")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownWB.instanceId), "元の白/青スピリットがデッキ下へ戻った")
    console.log("  ✓ CB07-062 動く場面（Q26286：多色同士の完全色一致）")
}

{
    // 動く場面＋候補絞り込み：赤スピリット2体と白スピリット1体が場にあり、赤の成熟期のみオープンされたとき、
    // 色が合わない白スピリットは戻す候補から除外され選べないこと
    const WHITE_SP = "CB07-021" // 白単色
    const s = createGame()
    const ownRed1 = inst(VANILLA, 2)
    const ownRed2 = inst(VANILLA, 2)
    const ownWhite = inst(WHITE_SP, 2)
    s.players.p1.field.spirits.push(ownRed1, ownRed2, ownWhite)
    s.players.p1.reserve = 10
    s.players.p1.hand = [BLUE_CARD]
    s.players.p1.deck = [GROWMON, VANILLA, VANILLA, VANILLA, ...s.players.p1.deck]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ブルーカード使用（複数色混在）が通ること: ${err}`)
    // オープン任意確認 → 使う
    assert(s.pendingChoice?.kind === "option", "オープン任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "オープンする")
    // コスト確認 → 払う（または対象選択へ）
    if (s.pendingChoice?.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "コストを払う")
    }
    assert(s.pendingChoice?.kind === "target", "戻すスピリット選択が出ること")
    assert(
        s.pendingChoice!.candidates!.includes(ownRed1.instanceId) &&
            s.pendingChoice!.candidates!.includes(ownRed2.instanceId) &&
            !s.pendingChoice!.candidates!.includes(ownWhite.instanceId),
        "色の合うカードがオープンされなかった白スピリットは候補から除外される",
    )
    assert(
        handleAction(s, "p1", { type: "resolveChoice", instanceId: ownWhite.instanceId }) !== null,
        "色の合わない白スピリットを選ぶと拒否される",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: ownRed1.instanceId }) === null, "赤スピリットを選ぶ")
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GROWMON), "グラウモンが召喚された")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ownWhite.instanceId), "白スピリットは場に残った")
    console.log("  ✓ CB07-062 色の合わないスピリットは戻す候補から除外され選べない")
}

// ============================================================
// 3. CB07-X04 セントガルゴモン（FCB07-19）
// ============================================================
{
    // #1 煌臨（白＆コスト6以上）＋ #2a 煌臨時：スピリット1体とバースト1つを内容確認後に好きな順番でデッキ下へ（Q13530）
    const MAILDRAMON = "CB07-025" // 白・コスト6
    const BURST_CARD = "CB07-026" // ヴァジラモン（バースト持ち）
    const s = createGame()
    enableSoulCore(s)
    const host = inst(MAILDRAMON, 4) // Lv3 になるよう4コア
    const att = inst(VANILLA, 1)
    s.players.p1.field.spirits.push(host, att)
    s.players.p1.hand = [SAINT_GARGO]
    const oppSp = inst(VANILLA, 1)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p2.burst = BURST_CARD
    s.players.p2.burstSet = true

    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→自分フラッシュ")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `セントガルゴモン煌臨が通ること: ${err}`)

    // 煌臨時効果の任意確認に「使う」
    assert(s.pendingChoice?.kind === "option", "煌臨時効果の任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "煌臨時効果を使う")

    // スピリット1体・バースト1つなので自動で2つ決まり、バースト内容を確認した上で orderPick が出る（Q13530）
    const ch = s.pendingChoice
    assert(ch !== null && ch.orderPick !== undefined, "順番選択（orderPick）が出ること")
    const burstId = burstZoneChoiceId("p2")
    const bIdx = ch!.orderPick!.keys.indexOf(burstId)
    assert(bIdx >= 0, "orderPick にバーストが含まれること")
    assert(ch!.orderPick!.cardIds[bIdx] === BURST_CARD, "orderPick の時点でバーストの中身（cardId）が確認できること（Q13530）")
    assert(s.players.p2.burstRevealedCardId === BURST_CARD, "バーストが公開状態になっていること")

    // バースト→スピリットの順でデッキの下へ戻す（先に選んだものが上側、後が最下段）
    assert(handleAction(s, "p1", { type: "resolveChoice", order: [burstId, oppSp.instanceId] }) === null, "順番決定")
    resolveAll(s)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットがデッキ下に戻った")
    assert(s.players.p2.burst === null, "相手バーストがデッキ下に戻った")
    const d = s.players.p2.deck
    assert(d[d.length - 2] === BURST_CARD && d[d.length - 1] === VANILLA, "選んだ順番どおりにデッキの下に積まれた")

    // #3 【煌臨中】Lv3：相手のスピリット/ネクサスの効果を受けない（マジック効果は受ける）
    const sg = s.players.p1.field.spirits.find((x) => x.cardId === SAINT_GARGO)!
    assert(boardResistanceAgainst(s, "p1", sg, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit" }) !== null, "煌臨中Lv3は相手スピリット効果を受けない")
    assert(boardResistanceAgainst(s, "p1", sg, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "nexus" }) !== null, "煌臨中Lv3は相手ネクサス効果を受けない")
    assert(boardResistanceAgainst(s, "p1", sg, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic" }) === null, "煌臨中Lv3は相手マジック効果を受ける")
    // Lv2に下げると耐性が消える
    sg.cores = 3
    assert(boardResistanceAgainst(s, "p1", sg, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit" }) === null, "Lv2では耐性が消える")
    console.log("  ✓ CB07-X04 #1/#2a/#3 煌臨・バースト確認後の順番選択(Q13530)・煌臨中Lv3耐性")
}

{
    // #2b アタック時：耐性持ちバースト（メギドラモン＋滅龍トラッシュ）はデッキ下に戻せない（Q13530）
    const MEGIDRAMON = "CB07-009" // トラッシュに滅龍がある間、セット中の自身は相手の効果を受けない
    const s = createGame()
    const sg = inst(SAINT_GARGO, 1)
    s.players.p1.field.spirits.push(sg)
    const oppSp = inst(VANILLA, 1)
    const oppNx = inst(D_ARK, 0)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p2.field.nexuses.push(oppNx)
    s.players.p2.burst = MEGIDRAMON
    s.players.p2.burstSet = true
    s.players.p2.trashCards = [GUILMON] // 滅龍がトラッシュにある → メギドラモンは効果を受けない

    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sg.instanceId }) === null, "セントガルゴモンアタック")
    // 任意確認 → 使う → 耐性持ちバーストは候補から外れるため、スピリットとネクサスだけが orderPick に出る
    assert(s.pendingChoice?.kind === "option", "アタック時任意確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "アタック時を使う")
    const ch = s.pendingChoice
    assert(ch !== null && ch.orderPick !== undefined, "スピリットとネクサスの2枚で順番選択が出る")
    assert(!ch!.orderPick!.keys.includes(burstZoneChoiceId("p2")), "耐性持ちバーストは候補に含まれない（Q13530）")
    resolveAll(s)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, "スピリットとネクサスがデッキ下に戻った")
    assert(s.players.p2.burst === MEGIDRAMON, "耐性持ちバーストは戻らず残った")
    console.log("  ✓ CB07-X04 #2b アタック時・耐性持ちバースト除外(Q13530)")
}

// ============================================================
// 4. CB07-X03 ベルゼブモン ブラストモード（FCB07-18）
// ============================================================
{
    // #1 相手リザーブ通常コアとの混在支払い（Q13526）→ 相手トラッシュへ（Q13527）＋ ソウルコア除外 ＋ 同名ターン1回 ＋ Q13528 同数選択 ＋ 入れ替え
    const PURPLE7 = "CB07-X03" // 紫1色コスト10（入れ替え対象に使える）
    const s = createGame()
    enableSoulCore(s)
    const swapTarget = inst(PURPLE7, 1) // Lv1・紫シンボル1つ（軽減1 → コスト5）
    s.players.p1.field.spirits.push(swapTarget)
    s.players.p1.soulCore = null
    s.players.p1.reserve = 2 // 自分通常コア2＋相手リザーブ通常コア3＝5 で払う
    s.players.p1.hand = [BEELZE_BM, BEELZE_BM]

    // 相手リザーブ：通常3＋ソウルコア1（計4）。最大3個までしか払えない
    s.players.p2.reserve = 4
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.trashCores = 0
    // 相手場にコア同数（3コア）のスピリット2体＋1コア1体（Q13528：同数から選べる）
    const oppA = inst(VANILLA, 3)
    const oppB = inst(VANILLA, 3)
    const oppC = inst(VANILLA, 1)
    s.players.p2.field.spirits.push(oppA, oppB, oppC)

    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: swapTarget.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→自分フラッシュ")

    // ソウルコア分を含めて4個指定すると拒否される
    const errSoul = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-X03-e2", oppReserveCores: 4 })
    assert(errSoul !== null, "相手リザーブの[ソウルコア]は支払いに使えない")

    // 相手リザーブから3個＋自分リザーブから2個でコスト5を混在支払い（Q13526）
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-X03-e2", oppReserveCores: 3 })
    assert(err === null, `ベルゼブモンBMの【チェンジ】混在支払いが通ること: ${err}`)
    assert(s.players.p1.reserve === 0, "自分リザーブから2個消費された")
    assert(s.players.p2.reserve === 1 && s.players.p2.soulCore?.zone === "reserve", "相手リザーブは[ソウルコア]1個だけ残った")
    assert(s.players.p2.trashCores === 3, "使用した相手コア3個は相手のトラッシュに置かれた（Q13527）")

    // Q13528：最もコアの多い oppA・oppB の2体が候補に出て、oppB を選べる
    assert(s.pendingChoice?.kind === "target", "最多コア同数で対象選択が出る（Q13528）")
    assert(
        s.pendingChoice!.candidates!.includes(oppA.instanceId) &&
            s.pendingChoice!.candidates!.includes(oppB.instanceId) &&
            !s.pendingChoice!.candidates!.includes(oppC.instanceId),
        "最多コアの2体だけが候補になる",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) === null, "oppB を選択")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppB.instanceId), "oppB のコアすべてがリザーブへ置かれて消滅")
    assert(s.players.p2.reserve === 4, "oppB のコア3個が相手リザーブへ置かれた（1+3=4）")

    // 入れ替え選択：swapTarget と回復状態で入れ替え
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates!.includes(swapTarget.instanceId), "入れ替え対象選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: swapTarget.instanceId }) === null, "入れ替え実行")
    const bmOnField = s.players.p1.field.spirits.find((x) => x.cardId === BEELZE_BM)
    assert(bmOnField !== undefined && !bmOnField.isRested, "ベルゼブモンBMが回復状態で入れ替わった")

    // 同名ターン1回：2枚目のベルゼブモンBMは同ターンに相手リザーブ払いが使えない
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス→再び自分フラッシュ")
    s.players.p1.reserve = 2
    const errSecond = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-X03-e2", oppReserveCores: 3 })
    assert(errSecond !== null, "2枚目は同名ターン1回のため相手リザーブ払いが拒否される")
    console.log("  ✓ CB07-X03 #1/#2 混在支払い(Q13526)・相手トラッシュ(Q13527)・ソウルコア除外・同名ターン1回・最多コア選択(Q13528)")
}

{
    // #1 相手アタックステップでは相手リザーブ払いが使えない ＋ #3 Lv2アタック時シンボル追加
    const s = createGame()
    const bm = inst(BEELZE_BM, 3) // Lv2
    s.players.p1.field.spirits.push(bm)
    s.players.p1.hand = [BEELZE_BM]
    s.players.p1.reserve = 0
    s.players.p2.reserve = 6
    const oppAtt = inst(VANILLA, 1)
    s.players.p2.field.spirits.push(oppAtt)

    // #3 Lv2アタック時：このバトルの間、紫シンボル+1（計2点ダメージ）
    toAttackPhase(s)
    const oppLifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: bm.instanceId }) === null, "ベルゼブモンBMアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス2")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === oppLifeBefore - 2, `Lv2アタック時の紫シンボル+1でライフが2減ること（実際: ${oppLifeBefore - s.players.p2.life}）`)

    // 相手アタックステップでは相手リザーブ払いが不可
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p2.field.spirits[0]!.isRested = false
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtt.instanceId }) === null, "相手アタック")
    const errOppTurn = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-X03-e2", oppReserveCores: 5 })
    assert(errOppTurn !== null, "相手アタックステップでは相手リザーブ払いが使えない")
    console.log("  ✓ CB07-X03 #1 相手ターン不可・#3 Lv2アタック時紫シンボル+1")
}

// ============================================================
// 5. CB07-050 グラニ（FCB07-11）
// ============================================================
{
    // Q21003（2体同時対象→1体選んで保護）＋ Q21006（すべて対象でスピリット状態召喚のグラニも巻き込まれて破壊）
    const s = createGame()
    const g1 = inst(GROWMON, 1) // 滅龍・コスト4・BP4000
    const g2 = inst(GROWMON, 1) // 滅龍・コスト4・BP4000
    s.players.p1.field.spirits.push(g1, g2)
    s.players.p1.hand = [GRANI]
    s.players.p1.reserve = 5
    s.turnPlayer = "p2"
    s.phase = "main"

    // 相手が「BP10000以下の相手のスピリットすべてを破壊」を発揮
    resolveAction(
        s,
        "p2",
        null,
        { type: "destroy", all: true, filter: { kinds: ["spirit"], maxBp: 10000 } },
        undefined,
        ["red"],
        "magic",
    )

    // グラニの召喚確認が出る
    assert(s.pendingChoice?.targetProtect?.stage === "offer", "相手効果の対象になった滅龍に対してグラニの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "グラニを1コスト支払って召喚する")
    // 合体先選択：スピリット状態で召喚（スキップ）を選ぶ（Q21006）
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.optional) {
        assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "スピリット状態で召喚（合体しない）")
    }
    // 置くコア数選択が出たら1コアで確定
    while (s.pendingChoice && s.pendingChoice.targetProtect === undefined) {
        const ch = s.pendingChoice
        if (ch.kind === "option") assert(handleAction(s, "p1", { type: "resolveChoice", option: ch.options![0]! }) === null, "召喚継続")
        else if (ch.kind === "target") assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: ch.candidates![0]! }) === null, "召喚継続")
        else break
    }
    // Q21003：滅龍2体が同時に対象になっているため、守る1体を選ぶ選択が出る
    assert(s.pendingChoice?.targetProtect?.stage === "pickTarget", "2体同時対象で守る1体を選ぶ選択が出る（Q21003）")
    assert(
        s.pendingChoice!.candidates!.includes(g1.instanceId) && s.pendingChoice!.candidates!.includes(g2.instanceId),
        "滅龍2体が保護候補になる",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId }) === null, "g1 を守る")
    resolveAll(s)

    assert(s.players.p1.field.spirits.some((x) => x.instanceId === g1.instanceId), "選んだ滅龍 g1 は破壊されず場に残った（Q21003）")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === g2.instanceId), "選ばなかった滅龍 g2 は破壊された（Q21003）")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === GRANI), "スピリット状態で召喚したグラニ(BP6000)も『すべて』破壊に巻き込まれて破壊された（Q21006）")
    console.log("  ✓ CB07-050 #1 Q21003(2体同時対象→1体選択)＋Q21006(すべて破壊にスピリット状態グラニも巻き込まれる)")
}

{
    // Q21004（コア除去対象でも召喚可だがコア除去自体は防げない）
    const s = createGame()
    const g1 = inst(GUILMON, 2) // 滅龍・コスト3（合体条件：滅龍＆コスト3以上、コア除去耐性なし）
    s.players.p1.field.spirits.push(g1)
    s.players.p1.hand = [GRANI]
    s.players.p1.reserve = 5
    s.turnPlayer = "p2"
    s.phase = "main"

    resolveAction(
        s,
        "p2",
        null,
        { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 },
        undefined,
        ["purple"],
        "magic",
    )
    assert(s.pendingChoice?.targetProtect?.stage === "offer", "コア除去の対象になった滅龍に対してもグラニが誘発する（Q21004）")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "グラニを1コスト支払って召喚する")
    // 直接合体（g1 を選ぶ）
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates!.includes(g1.instanceId), "滅龍スピリットへの直接合体先が選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId }) === null, "g1 に直接合体召喚")
    // 置くコア数：0個を選ぶ
    assert(s.pendingChoice?.kind === "option", "直接合体時の置くコア数選択が出る")
    const opt0 = s.pendingChoice!.options!.find((o) => o.startsWith("コア0個"))!
    assert(opt0 !== undefined, "直接合体ではコア0個が選べる")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt0 }) === null, "コア0個で直接合体")
    resolveAll(s)

    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === GRANI), "グラニが直接合体して場に出た")
    assert(g1.cores === 1, `コア除去自体は防げずコアが1個取り除かれた（Q21004, 実際: ${g1.cores}）`)
    console.log("  ✓ CB07-050 #1 Q21004(コア除去対象でも召喚可・コア除去は防がない)")
}

{
    // Q21005（コア1個の滅龍がコア1個除去の対象 → グラニを直接合体してコアを1個置き、消滅しないようにする）
    const s = createGame()
    const g1 = inst(GUILMON, 1) // コア1個の滅龍・コスト3
    s.players.p1.field.spirits.push(g1)
    s.players.p1.hand = [GRANI]
    s.players.p1.reserve = 5
    s.turnPlayer = "p2"
    s.phase = "main"

    resolveAction(
        s,
        "p2",
        null,
        { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 },
        undefined,
        ["purple"],
        "magic",
    )
    assert(s.pendingChoice?.targetProtect?.stage === "offer", "コア1個の滅龍へのコア除去でグラニが誘発する（Q21005）")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "グラニを1コスト支払って召喚する")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates!.includes(g1.instanceId), "直接合体先に g1 が選べる（Q21005）")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId }) === null, "g1 に直接合体召喚")
    // 直接合体時にコア1個を置いて合体先へ移すことで、直後のコア1個除去で消滅しない（Q21005）
    assert(s.pendingChoice?.kind === "option", "直接合体時に置くコア数選択が出る（Q21005）")
    const opt1 = s.pendingChoice!.options!.find((o) => o.startsWith("コア1個"))!
    assert(opt1 !== undefined, "直接合体時にコア1個を置く選択がある（Q21005）")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt1 }) === null, "コア1個を置いて直接合体")
    resolveAll(s)

    assert(s.players.p1.field.spirits.some((x) => x.instanceId === g1.instanceId), "コアを1個置いたため消滅せず場に残った（Q21005）")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === GRANI), "グラニが直接合体して残っている（Q21005）")
    assert(g1.cores === 1, `1+1-1 でコア1個で残っている（Q21005, 実際: ${g1.cores}）`)
    console.log("  ✓ CB07-050 #1 Q21005(直接合体してコアを置き消滅を防ぐ)")
}

{
    // Q21009（手札/デッキバウンス対象時に元効果解決前に耐性を付与してバウンスを防ぐ）＋ Q21007（耐性持ち滅龍は対象にならず不発）
    const s = createGame()
    const g1 = inst(GROWMON, 1)
    s.players.p1.field.spirits.push(g1)
    s.players.p1.hand = [GRANI]
    s.players.p1.reserve = 5
    s.turnPlayer = "p2"
    s.phase = "main"

    resolveAction(
        s,
        "p2",
        null,
        { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } },
        undefined,
        ["white"],
        "magic",
    )
    assert(s.pendingChoice?.targetProtect?.stage === "offer", "バウンス対象時にグラニの確認が出る（Q21009）")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "グラニを召喚")
    if (s.pendingChoice?.kind === "target" && s.pendingChoice.candidates!.includes(g1.instanceId)) {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: g1.instanceId }) === null, "g1 に合体")
    }
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === g1.instanceId), "元効果解決前に耐性が付与され、手札に戻らなかった（Q21009）")

    // 同じターン中のデッキ下戻しも防ぐ
    resolveAction(
        s,
        "p2",
        null,
        { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit"] } },
        undefined,
        ["white"],
        "magic",
    )
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === g1.instanceId), "同ターン中の相手効果によるデッキ下戻しも防いだ")

    // Q21007：すでに効果を受けない耐性を持つ滅龍が対象の場合はグラニを使えない
    const s2 = createGame()
    const gImmune = inst(GROWMON, 1)
    gImmune.immuneAgainstThisTurn = ["magic"]
    s2.players.p1.field.spirits.push(gImmune)
    s2.players.p1.hand = [GRANI]
    s2.players.p1.reserve = 5
    s2.turnPlayer = "p2"
    s2.phase = "main"
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "magic")
    assert(s2.pendingChoice?.targetProtect === undefined, "効果を受けない滅龍に対してはグラニの確認が出ない（Q21007）")
    console.log("  ✓ CB07-050 #1 Q21009(手札/デッキ戻し防止)＋Q21007(耐性持ち滅龍は不発)")
}

{
    // #2 合体中アタック時：相手デッキ上1枚破棄→破棄したカードと同じ系統の相手スピリット1体破壊（一致・不一致）
    const s = createGame()
    const host = inst(GROWMON, 1) // 滅龍・コスト4
    const grani = inst(GRANI, 0)
    host.braveRefs = [{ slot: "single", instanceId: grani.instanceId }]
    grani.braveCombined = true
    s.players.p1.field.spirits.push(host)
    s.players.p1.field.combinedBraves.push(grani)

    const oppMatch = inst(GUILMON, 1) // 成長期・滅龍
    const oppOther = inst(VANILLA, 1) // 別系統
    s.players.p2.field.spirits.push(oppMatch, oppOther)
    // 相手デッキ上を GROWMON（成熟期・滅龍）にする → oppMatch（滅龍）と系統一致、oppOther は不一致
    s.players.p2.deck = [GROWMON, ...s.players.p2.deck]

    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "グラニ合体アタック")
    resolveAll(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppMatch.instanceId), "破棄したカードと同じ系統（滅龍）の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppOther.instanceId), "系統が一致しない相手スピリットは破壊されない")
    console.log("  ✓ CB07-050 #2 合体中アタック時（sameFamilyAsLast：系統一致のみ破壊）")
}

void [GRANI, BLUE_CARD, BEELZE_BM, SAINT_GARGO, HUGE_SP, ULT_LOW, getCard]
console.log("part2104: CB07-u05 全5枚 OK")
