// smoke パート1310（BS30 u03：F3・F4・N1。堕天騎士ベリアルド 013-1／ザンデ・ミリオン X05-2／サターンスレイヴ 058-3）
// F3：消滅・破壊の「離れる直前に下にカードがあった」軸（subjectUnderCardsMin。event の引数で運ぶ。#934 論点1・3）
// F4：destroyOwnSpirit に combinedOnly・includeUltimates（X05-2 のブロック追加コスト。#934 論点2）
// N1：borrowUTrigger（058-3。バトル時の entry は合体アタック時に選んでその場で発揮。TIMING_CHART §1.9・Q20504。#934 論点4）
import { assert, getCard, resolveAction } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx, Side } from "./scenario"
import { CARD_DB } from "../../server/src/logic/GameState"
import { summonConditionMet } from "../../server/src/logic/summonGate"
import { countSpiritsWeighted, spiritCountWeight } from "../../shared/rules"

const S007 = "BS30-007" // ボーン・スカウト
const S008 = "BS30-008" // 生還者シールデンリッター
const BERI = "BS30-013" // 堕天騎士ベリアルド
const X05 = "BS30-X05" // アルティメット・ザンデ・ミリオン
const SLAVE = "BS30-058" // 土星神剣サターンスレイヴ
const VAN = "BS01-002" // ロクケラトプス（バニラ・コスト1・BP1000）
const MELT = "BS03-009" // 火吹きメルト（バニラ・コスト5・BP4000）
const IBARN = "BS01-005" // アイバーン（コスト2）
const KEPHARE = "BS20-055" // ティロック・ケファレ（ブレイヴ。合体条件コスト4以上）
const LENDER42 = "BS29-042" // アルティメット・ダーク・ティラノザウラー（アタック時Uトリガー・count1・ヒット時破壊）
const LENDERX04 = "BS27-X04" // 神狼テンペスター（アタック時Uトリガー・Lv4-5・count2）
const LENDER28 = "SD28-008" // 剛の剣聖ルビート（アタック時Uトリガー・Lv4・合体時のみ）
const LENDER22 = "SD22-008" // アルティメット・ティガルド（バトル時Uトリガー・Lv4・count1）
const VERZA = "BS25-033" // 運命姫神ヴェルザンディ（【超装甲：紫】）

// テスト用カード（バニラ土台 BS01-002 から。part1308 と同じ作り方）
const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(VAN), cardId: id, cost, ...extra })
    return id
}
const BIG = vanilla("TEST-1310-BIG", 1, { type: "spirit", levels: [{ level: 1, cores: 1, bp: 15000 }] }) // F3-A の破壊役
const HOST = vanilla("TEST-1310-HOST", 4, { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 5000 }] }) // N1 の合体ホスト（コスト4）
const HOSTULT = vanilla("TEST-1310-HOSTULT", 6, { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 11000 }] }) // F4-B の合体アルティメット
const COST1 = vanilla("TEST-1310-COST1", 1) // Uトリガーで置くカード（コスト1）
const COST5 = vanilla("TEST-1310-COST5", 5) // Uトリガーで置くカード（コスト5）
const COST6 = vanilla("TEST-1310-COST6", 6) // Uトリガーで置くカード（コスト6）
const PCOST1 = vanilla("TEST-1310-PCOST1", 1, { colors: ["purple"] }) // 紫のバニラ（コスト1。008-2 で置くカード／007-1 の比較役）
const PCOST5 = vanilla("TEST-1310-PCOST5", 5, { colors: ["purple"] }) // 紫のバニラ（コスト5。008-2 で置くカード）
// 008-2 用：相手のアタック時Uトリガー役（ヒット効果なし。count 枚置く）。SD28 の U_ONE と同じ形
const uTrigUlt = (id: string, name: string, count: number): string => {
    CARD_DB.set(id, {
        ...getCard(VAN), cardId: id, name, type: "ultimate", colors: ["red"], cost: 7,
        levels: [{ level: 3, cores: 1, bp: 6000 }],
        effect: "（テスト用）アタック時、Uトリガーを行う。",
        effects: [{ id: `${id}-e1`, kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: { type: "uTrigger", count, hit: [] } }],
    } as never)
    return id
}
const UTRIG = uTrigUlt("TEST-1310-UTRIG", "UトリガーのU", 1)
const UTRIG2 = uTrigUlt("TEST-1310-UTRIG2", "WUトリガーのU", 2)
// F3-G 用の監視役：相手のスピリットが消滅/破壊されたとき、消滅/破壊待機のスピリットを手札に戻す（任意）。
// eventTargets は opponentSpiritDestroyed では結ばれない（filter.ts：結ばれずに残れば対象なし）ので使わない。
// W1＝素の return（列の先頭の主体＝S1 だけ戻す）。W2＝素の return（S1-item frame は vanish ガードでスキップされ
// groupOnce を消費しないので、S2-item frame が届いて S2 を戻す。frame の requiresVanishWaitingOf が無いと届かない）
const watcher = (id: string, name: string, action: Record<string, unknown>): string => {
    CARD_DB.set(id, {
        ...getCard(VAN), cardId: id, name,
        effect: "（テスト用）相手のスピリットが消滅/破壊されたとき、そのスピリットを手札に戻す。",
        effects: [{ id: `${id}-e1`, kind: "fieldEvent", event: "opponentSpiritDestroyed", alsoOnVanish: true, levels: [1], optional: true,
            action: action as any }],
    })
    return id
}
const W1 = watcher("TEST-1310-W1", "F3G監視テスト1", { type: "return", to: "hand", count: 1 })
const W2 = watcher("TEST-1310-W2", "F3G監視テスト2", { type: "return", to: "hand", count: 1 })

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[S007, "ボーン・スカウト"], [S008, "生還者シールデンリッター"], [BERI, "堕天騎士ベリアルド"], [X05, "アルティメット・ザンデ・ミリオン"], [SLAVE, "土星神剣サターンスレイヴ"],
        [LENDER42, "アルティメット・ダーク・ティラノザウラー"], [LENDERX04, "神狼テンペスター"], [LENDER28, "剛の剣聖ルビート"], [LENDER22, "アルティメット・ティガルド"], [VERZA, "運命姫神ヴェルザンディ"]]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id}は${name}`)
    // 013-1 は opponentSpiritDestroyed の 1 entry（下にカードがある軸つき）
    const beri = getCard(BERI)
    const beriE1 = beri.effects.find((e) => e.id === "BS30-013-e1") as any
    assert(beriE1?.kind === "fieldEvent" && beriE1.event === "opponentSpiritDestroyed" && beriE1.subjectUnderCardsMin === 1,
        "013-1 は opponentSpiritDestroyed の 1 entry（subjectUnderCardsMin:1）")
    assert(beri.effects.filter((e) => (e as any).event === "opponentSpiritDestroyed").length === 1, "013-1 は 1 entry だけ（破壊と消滅を分けない）")
    // 058-2 は costDelta setTo 2 whileCombined（ブレイヴ自身のコストを2として扱う）
    const slave = getCard(SLAVE)
    const slaveE1 = slave.effects.find((e) => e.id === "BS30-058-e1") as any
    assert(slaveE1?.kind === "costDelta" && slaveE1.setTo === 2 && slaveE1.whileCombined === true, "058-2 は costDelta setTo:2 whileCombined")
    // 058-3 は borrowUTrigger
    const slaveE2 = slave.effects.find((e) => e.id === "BS30-058-e2") as any
    assert(slaveE2?.kind === "triggered" && slaveE2.trigger === "onAttack" && slaveE2.whileCombined === true
        && (slaveE2.action as any)?.type === "borrowUTrigger", "058-3 は borrowUTrigger（合体時・アタック時）")
    // X05-2 は blockCost destroyOwnSpirit + combinedOnly + includeUltimates
    const x05 = getCard(X05)
    const x05E1 = x05.effects.find((e) => e.id === "BS30-X05-e1") as any
    const block = (x05E1?.action as any)?.content?.find((c: any) => c.type === "blockCost")
    assert(x05E1?.kind === "fieldEvent" && x05E1.event === "anySpiritAttacked" && block?.cost === "destroyOwnSpirit"
        && block.combinedOnly === true && block.includeUltimates === true, "X05-2 は blockCost destroyOwnSpirit（combinedOnly・includeUltimates）")
}

// 「〜することで」は任意（確認つき）。確認の選択待ちが出ていれば「はい」「いいえ」を答える（出ていなければ何もしない）
const confirm = (t: ScenarioCtx, side: Side, yes: boolean) => {
    const pc = t.state.pendingChoice
    if (!pc || pc.kind !== "option" || !pc.options) return
    const hit = pc.options.find((o) => (yes ? /はい|する|払|発動/ : /いいえ|しない|しません/).test(o) && (yes ? !/しない|しません/.test(o) : true))
    if (!yes && hit === undefined) return t.act(side, { type: "resolveChoice" })
    t.act(side, { type: "resolveChoice", option: hit ?? pc.options[0] ?? "" })
}
// 同時に誘発した効果の「どれから解決するか」（ターンプレイヤーが選ぶ）。option なら文言が re に合うもの、それ以外は対象の instanceId で答える
const order = (t: ScenarioCtx, side: Side, re: RegExp, instanceId?: string) => {
    const pc = t.state.pendingChoice
    if (!pc) return
    if (pc.kind === "option" && pc.options) t.act(side, { type: "resolveChoice", option: pc.options.find((o) => re.test(o)) ?? pc.options[0] ?? "" })
    else t.act(side, instanceId ? { type: "resolveChoice", instanceId } : { type: "resolveChoice" })
}
// カード選択の待ち（count:"all" で候補が2枚以上のとき、対話では1枚ずつ選ばせる）。先頭の候補を選ぶ
const pickCard = (t: ScenarioCtx, side: Side) => {
    const pc = t.state.pendingChoice
    if (!pc || pc.kind !== "card") return
    const idx = pc.cardIndices?.[0]
    t.act(side, idx === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", cardIndex: idx })
}
// アタック→フラッシュ①を閉じる→ブロック→フラッシュ②を閉じる（バトル解決まで進む）
const attackAndBlock = (t: ScenarioCtx, attackerLabel: string, blockerLabel: string) => {
    t.act("me", { type: "attack", instanceId: t.id(attackerLabel) })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id(blockerLabel) })
    t.closeFlash()
}
const oppLife = (t: ScenarioCtx): number => t.state.players[t.opp].life
const oppReserve = (t: ScenarioCtx): number => t.state.players[t.opp].reserve
const oppDeckCount = (t: ScenarioCtx): number => t.state.players[t.opp].deck.length
const oppTrash = (t: ScenarioCtx): string[] => t.state.players[t.opp].trashCards
const fieldCardIds = (t: ScenarioCtx, pid: "me" | "opp"): string[] => {
    const p = t.state.players[pid === "me" ? t.me : t.opp]
    return [...p.field.spirits, ...p.field.ultimates, ...p.field.combinedBraves].map((x) => x.cardId)
}
const onFieldCard = (t: ScenarioCtx, pid: "me" | "opp", cardId: string): boolean => fieldCardIds(t, pid).includes(cardId)
const inTrash = (t: ScenarioCtx, pid: "me" | "opp", cardId: string): boolean =>
    t.state.players[pid === "me" ? t.me : t.opp].trashCards.includes(cardId)
// Uトリガーで置くカードを先頭に置いたデッキ（先頭が一番上。置いた後は 40 枚）
const riggedDeck = (top: string): string[] => [top, ...Array(40).fill(VAN)]

console.log("=== F3：013-1（消滅/破壊・下にカードがある）===")
scenario({
    name: "f3-破壊・下にカードあり→ライフクラッシュ1回",
    start: { phase: "attack", me: { spirits: [{ card: BERI, label: "B" }, { card: BIG, label: "A" }] }, opp: { spirits: [{ card: VAN, label: "S" }] } },
    steps(t) {
        t.inst("S").underCards = [VAN]
        attackAndBlock(t, "A", "S")
        assert(oppLife(t) === 4, "下にカードがあるスピリットが破壊されたらライフクラッシュ1回（相手ライフ 5→4）")
        assert(oppReserve(t) === 12, "破壊されたスピリットのコア1個＋ライフのコア1個で相手のリザーブ 10→12")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f3-消滅・下にカードあり→ライフクラッシュ1回",
    start: { phase: "attack", me: { spirits: [{ card: BERI, label: "B" }] }, opp: { spirits: [{ card: VAN, label: "S" }] } },
    steps(t) {
        t.inst("S").underCards = [VAN]
        resolveAction(t.state, t.me, t.inst("B"), { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
        assert(oppLife(t) === 4, "下にカードがあるスピリットが消滅したらライフクラッシュ1回（相手ライフ 5→4）")
        assert(oppReserve(t) === 12, "取り除いたコア1個＋ライフのコア1個で相手のリザーブ 10→12")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f3-同時消滅2体・下にカードあり→ライフクラッシュ1回",
    start: { phase: "attack", me: { spirits: [{ card: BERI, label: "B" }] }, opp: { spirits: [{ card: VAN, label: "S1" }, { card: VAN, label: "S2" }] } },
    steps(t) {
        t.inst("S1").underCards = [VAN]
        t.inst("S2").underCards = [VAN]
        resolveAction(t.state, t.me, t.inst("B"), { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 2 })
        assert(oppLife(t) === 4, "同時に2体消滅してもライフクラッシュは1回（相手ライフ 5→4）")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f3-消滅・下にカードなし→ライフクラッシュなし",
    start: { phase: "attack", me: { spirits: [{ card: BERI, label: "B" }] }, opp: { spirits: [{ card: VAN, label: "S" }] } },
    steps(t) {
        resolveAction(t.state, t.me, t.inst("B"), { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
        assert(oppLife(t) === 5, "下にカードがなければライフクラッシュしない（相手ライフ 5のまま）")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f3-自分のスピリットの消滅→ライフクラッシュなし",
    start: { phase: "attack", me: { spirits: [{ card: BERI, label: "B" }, { card: VAN, label: "S" }] }, opp: {} },
    steps(t) {
        t.inst("S").underCards = [VAN]
        resolveAction(t.state, t.me, t.inst("B"), { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "one", count: 1, filter: { cost: { max: 1 } } })
        assert(oppLife(t) === 5, "自分のスピリットが消滅してもライフクラッシュしない（相手ライフ 5のまま）")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f3-破壊と消滅の混在バッチ→ライフクラッシュ1回",
    start: { phase: "attack", me: { spirits: [{ card: BERI, label: "B" }] }, opp: { spirits: [{ card: VAN, label: "S1" }, { card: IBARN, label: "S2" }] } },
    steps(t) {
        t.inst("S1").underCards = [VAN]
        t.inst("S2").underCards = [VAN]
        resolveAction(t.state, t.me, t.inst("B"), { type: "sequence", actions: [
            { type: "destroy", count: 1, filter: { cost: { max: 1 } } },
            { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1, filter: { cost: { min: 2 } } },
        ] })
        assert(oppLife(t) === 4, "破壊と消滅が同じ効果で起きてもライフクラッシュは1回（相手ライフ 5→4）")
        assert(inTrash(t, "opp", VAN) && inTrash(t, "opp", IBARN), "破壊された S1 と消滅した S2 の両方がトラッシュへ")
    },
    expect: [], ignore: /.*/,
})
// F3-G：消滅待機のガード（1体でも残っていれば発揮・全員戻れば不発。CONFIRMED_RULES 2026-11-26）。
// 対話モードで解決順を聞かせ、監視役の「手札に戻す」を先に解決してから 013-1 を解決する。
scenario({
    name: "f3-ガード・1体戻っても残り1体でライフクラッシュ1回",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: BERI, label: "B" }, { card: W1, label: "W" }] }, opp: { spirits: [{ card: VAN, label: "S1" }, { card: VAN, label: "S2" }] } },
    steps(t) {
        t.inst("S1").underCards = [VAN]
        t.inst("S2").underCards = [VAN]
        resolveAction(t.state, t.me, t.inst("B"), { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 2 })
        // 対話モードでは spread の選択も聞かれる。S1 を選ぶと残り1候補の S2 は自動で選ばれ、解決順の確認まで進む
        t.act("me", { type: "resolveChoice", instanceId: t.id("S1") })
        order(t, "me", /監視/) // 監視を先に解決する
        confirm(t, "me", true) // 監視を発動し、消滅待機の1体を手札に戻す
        assert(t.state.players[t.opp].hand.includes(VAN), "監視で消滅待機の1体が手札に戻る")
        assert(oppLife(t) === 4, "1体が戻っても残り1体の消滅待機があるのでライフクラッシュ1回（相手ライフ 5→4）")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f3-ガード・両方戻ればライフクラッシュなし",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: BERI, label: "B" }, { card: W1, label: "W1" }, { card: W2, label: "W2" }] }, opp: { spirits: [{ card: VAN, label: "S1" }, { card: VAN, label: "S2" }] } },
    steps(t) {
        t.inst("S1").underCards = [VAN]
        t.inst("S2").underCards = [VAN]
        resolveAction(t.state, t.me, t.inst("B"), { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 2 })
        // 対話モードでは spread の選択も聞かれる。S1 を選ぶと残り1候補の S2 は自動で選ばれ、解決順の確認まで進む
        t.act("me", { type: "resolveChoice", instanceId: t.id("S1") })
        order(t, "me", /監視テスト1/) // 監視1を先に解決する
        confirm(t, "me", true) // 監視1を発動し、消滅待機の1体を手札に戻す
        order(t, "me", /監視テスト2/) // 監視2を次に解決する
        confirm(t, "me", true) // 監視2を発動し、残りの消滅待機も手札に戻す
        assert(t.state.players[t.opp].hand.filter((c) => c === VAN).length === 2, "監視2体で消滅待機の2体とも手札に戻る")
        assert(oppLife(t) === 5, "消滅待機が全員戻ればライフクラッシュしない（相手ライフ 5のまま）")
    },
    expect: [], ignore: /.*/,
})

console.log("=== F4：X05-2（ブロックの追加コスト・合体したものだけ）===")
scenario({
    name: "f4-合体スピリットを破壊してブロック",
    start: { phase: "attack", me: { ultimates: [{ card: X05, label: "X", cores: 2 }] }, opp: { spirits: [{ card: VAN, label: "B" }, { card: MELT, label: "C", brave: { card: KEPHARE } }, { card: VAN, label: "U" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("B") })
        assert(!onFieldCard(t, "opp", MELT), "ブロックの追加コストで合体スピリットが破壊される")
        assert(inTrash(t, "opp", MELT), "破壊された合体スピリットはトラッシュへ")
        assert(onFieldCard(t, "opp", VAN), "ブロッカーと合体していないスピリットは残る")
        t.closeFlash()
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f4-合体アルティメットも破壊してブロック",
    start: { phase: "attack", me: { ultimates: [{ card: X05, label: "X", cores: 2 }] }, opp: { spirits: [{ card: VAN, label: "B" }], ultimates: [{ card: HOSTULT, label: "CU", brave: { card: SLAVE } }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("B") })
        assert(!onFieldCard(t, "opp", HOSTULT), "ブロックの追加コストで合体アルティメットも破壊される")
        assert(inTrash(t, "opp", HOSTULT), "破壊された合体アルティメットはトラッシュへ")
        assert(onFieldCard(t, "opp", VAN), "ブロッカーは残る")
        t.closeFlash()
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f4-ブロッカー自身が合体していればブロックできない",
    start: { phase: "attack", me: { ultimates: [{ card: X05, label: "X", cores: 2 }] }, opp: { spirits: [{ card: MELT, label: "B", brave: { card: KEPHARE } }, { card: VAN, label: "U" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.closeFlash()
        t.actRejected("opp", { type: "block", instanceId: t.id("B") })
        assert(onFieldCard(t, "opp", MELT), "ブロックできなかった合体スピリットは場に残る")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f4-合体が【超装甲：紫】ならブロックできない",
    start: { phase: "attack", me: { ultimates: [{ card: X05, label: "X", cores: 2 }] }, opp: { spirits: [{ card: VAN, label: "B" }, { card: VERZA, label: "V", brave: { card: KEPHARE } }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.closeFlash()
        t.actRejected("opp", { type: "block", instanceId: t.id("B") })
        assert(onFieldCard(t, "opp", VERZA), "【超装甲：紫】の合体スピリットは破壊できず場に残る")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "f4-合体していないスピリットだけではブロックできない",
    start: { phase: "attack", me: { ultimates: [{ card: X05, label: "X", cores: 2 }] }, opp: { spirits: [{ card: VAN, label: "B" }, { card: VAN, label: "U" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.closeFlash()
        t.actRejected("opp", { type: "block", instanceId: t.id("B") })
        assert(onFieldCard(t, "opp", VAN), "ブロックできなかったスピリットは場に残る")
    },
    expect: [], ignore: /.*/,
})

console.log("=== N1：058-3（borrowUTrigger・合体アタック時に選んでその場で発揮）===")
scenario({
    name: "n1-自分の貸し手のUトリガーを借りる・置いたコスト5がヒット",
    start: { phase: "attack", me: { ultimates: [{ card: HOST, label: "H", brave: { card: SLAVE } }, { card: LENDER42, label: "L" }] }, opp: { spirits: [{ card: VAN, label: "V" }], deck: riggedDeck(COST5) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("H") })
        t.closeFlash()
        assert(!onFieldCard(t, "opp", VAN), "借りたUトリガーのヒット効果で相手のスピリットが破壊される")
        assert(inTrash(t, "opp", COST5), "置いたコスト5のカードはトラッシュへ")
        assert(oppDeckCount(t) === 40, "Uトリガーでデッキから1枚置いた（41→40）")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "n1-合体コスト6・置いたコスト6はヒットしない（058-2 の反映）",
    start: { phase: "attack", me: { ultimates: [{ card: HOST, label: "H", brave: { card: SLAVE } }, { card: LENDER42, label: "L" }] }, opp: { spirits: [{ card: VAN, label: "V" }], deck: riggedDeck(COST6) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("H") })
        t.closeFlash()
        assert(onFieldCard(t, "opp", VAN), "合体コストは 4+2=6 なので置いたコスト6はヒットせず、相手のスピリットは残る")
        assert(inTrash(t, "opp", COST6), "置いたコスト6のカードはトラッシュへ")
        assert(oppDeckCount(t) === 40, "Uトリガーでデッキから1枚置いた（41→40）")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "n1-相手の貸し手のUトリガーも借りられる",
    start: { phase: "attack", me: { ultimates: [{ card: HOST, label: "H", brave: { card: SLAVE } }] }, opp: { spirits: [{ card: VAN, label: "V" }], ultimates: [{ card: LENDER42, label: "L" }], deck: riggedDeck(COST5) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("H") })
        t.closeFlash()
        assert(!onFieldCard(t, "opp", VAN), "相手の貸し手のUトリガーを借りてもヒット効果で相手のスピリットが破壊される")
        assert(inTrash(t, "opp", COST5), "置いたコスト5のカードはトラッシュへ")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "n1-Lvが足りない貸し手は借りられない",
    start: { phase: "attack", me: { ultimates: [{ card: HOST, label: "H", brave: { card: SLAVE } }] }, opp: { ultimates: [{ card: LENDERX04, label: "L", cores: 1 }], deck: riggedDeck(COST5) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("H") })
        t.closeFlash()
        assert(oppDeckCount(t) === 41, "Lv3 のテンペスター（Uトリガーは Lv4-5）は借りられないのでデッキは減らない")
        assert(!inTrash(t, "opp", COST5), "置いたカードはない")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "n1-合体していない貸し手の合体時Uトリガーは借りられない",
    start: { phase: "attack", me: { ultimates: [{ card: HOST, label: "H", brave: { card: SLAVE } }] }, opp: { ultimates: [{ card: LENDER28, label: "L", cores: 3 }], deck: riggedDeck(COST5) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("H") })
        t.closeFlash()
        assert(oppDeckCount(t) === 41, "合体していないルビート（Uトリガーは合体時のみ）は借りられないのでデッキは減らない")
        assert(!inTrash(t, "opp", COST5), "置いたカードはない")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "n1-バトル時の entry は合体アタック時に選んでその場で発揮",
    start: { phase: "attack", me: { ultimates: [{ card: HOST, label: "H", brave: { card: SLAVE } }] }, opp: { ultimates: [{ card: LENDER22, label: "L", cores: 3 }], deck: riggedDeck(COST1) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("H") })
        // フラッシュ①もブロックもまだ：アタック宣言の時点で借りたバトル時Uトリガーが発揮されている
        assert(oppDeckCount(t) === 40, "バトル時のUトリガーも合体アタック時にその場で発揮される（デッキ 41→40）")
        assert(inTrash(t, "opp", COST1), "置いたコスト1のカードはトラッシュへ")
        t.closeFlash()
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "n1-貸し手が2体いても1アタックで借りるのは1つだけ",
    start: { phase: "attack", me: { ultimates: [{ card: HOST, label: "H", brave: { card: SLAVE } }, { card: LENDER42, label: "L1" }, { card: LENDERX04, label: "L2", cores: 3 }] }, opp: { deck: riggedDeck(COST5) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("H") })
        t.closeFlash()
        assert(oppDeckCount(t) === 40, "貸し手が2体いても借りる Uトリガーは1つだけ（置くのは1枚）")
        assert(inTrash(t, "opp", COST5), "置いたコスト5のカードはトラッシュへ")
    },
    expect: [], ignore: /.*/,
})

console.log("=== 007-1：自分のアルティメット召喚時、このスピリットを3体として数える（countAsMultiple）===")
scenario({
    name: "007-1-アルティメット召喚時、007は3体分として数える",
    start: { me: { spirits: [{ card: S007, label: "S", cores: 1 }] } },
    steps(t) {
        const s = t.state
        const scout = t.inst("S")
        assert(spiritCountWeight(s, t.me, t.me, scout) === 3, "007は持ち主の数えで3体分")
        assert(spiritCountWeight(s, t.me, t.me, scout, "spirit") === 1, "スピリットの数えでは1体分（sourceTypes は ultimate）")
        assert(countSpiritsWeighted(s, t.me, t.me) === 3, "007だけの場は3体分")
        // X05 の召喚条件（自分の紫スピリット2体以上）：007 1体だけで満たす
        assert(summonConditionMet(s, t.me, getCard(X05)) === true, "X05の召喚条件（紫スピリット2体以上）を007 1体で満たす")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "007-1-比較：紫のバニラ1体だけではX05の召喚条件を満たさない",
    start: { me: { spirits: [{ card: PCOST1, label: "P", cores: 1 }] } },
    steps(t) {
        assert(summonConditionMet(t.state, t.me, getCard(X05)) === false, "紫スピリット1体だけではX05の召喚条件（2体以上）を満たさない")
        assert(countSpiritsWeighted(t.state, t.me, t.me) === 1, "バニラは1体分")
    },
    expect: [], ignore: /.*/,
})

console.log("=== 008-2：相手のUトリガーで置かれた紫のカードを、Uトリガー後にコストを支払わずに召喚 ===")
const riggedDeck2 = (top1: string, top2: string): string[] => [top1, top2, ...Array(39).fill(VAN)]
scenario({
    name: "008-2-相手のUトリガーで置かれた紫のカードを召喚する",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: S008, label: "S", cores: 3 }], deck: riggedDeck(PCOST1) }, opp: { ultimates: [{ card: UTRIG, label: "敵U" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("敵U") })
        confirm(t, "me", true) // 008-2 の ask（発動する）
        assert(onFieldCard(t, "me", PCOST1), "Uトリガーで置かれた紫のカードを召喚する")
        assert(!inTrash(t, "me", PCOST1), "召喚したカードはトラッシュに残らない")
        t.closeFlash()
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "008-2-WUで置かれた紫のカード2枚とも召喚する",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: S008, label: "S", cores: 3 }], deck: riggedDeck2(PCOST1, PCOST5) }, opp: { ultimates: [{ card: UTRIG2, label: "敵U" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("敵U") })
        confirm(t, "me", true) // 008-2 の ask（1回の確認で全部）
        pickCard(t, "me") // 候補2枚のときは1枚ずつ選ばせる（2枚目は候補1枚になり自動で召喚される）
        pickCard(t, "me")
        assert(onFieldCard(t, "me", PCOST1) && onFieldCard(t, "me", PCOST5), "WUで置かれた紫のカード2枚とも召喚する")
        t.closeFlash()
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "008-2-紫でないカードは召喚しない",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: S008, label: "S", cores: 3 }], deck: riggedDeck(VAN) }, opp: { ultimates: [{ card: UTRIG, label: "敵U" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("敵U") })
        t.closeFlash()
        assert(!onFieldCard(t, "me", VAN), "紫でないカードは召喚しない")
        assert(inTrash(t, "me", VAN), "置かれた赤のカードはトラッシュのまま")
    },
    expect: [], ignore: /.*/,
})
scenario({
    name: "008-2-Lv1では発揮しない",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: S008, label: "S", cores: 1 }], deck: riggedDeck(PCOST1) }, opp: { ultimates: [{ card: UTRIG, label: "敵U" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("敵U") })
        t.closeFlash()
        assert(!onFieldCard(t, "me", PCOST1), "Lv1では召喚しない")
        assert(inTrash(t, "me", PCOST1), "置かれた紫のカードはトラッシュのまま")
    },
    expect: [], ignore: /.*/,
})

console.log("すべてのチェックに合格しました 🎉（part1310）")
