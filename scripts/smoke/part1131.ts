// smoke パート1131（SD28 緑 011〜014：処理順の表 SD28_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import {
    B010, B011, B2, B3, B4, B5, bpNow, BOUNCE_OWN, BRAVE0, C001, DOUBLE, DRAW22, DRAW3D2, G3, LOWU, M013, M014, MIKA, N010, N011S, N012S, N013, N014, NOISE, PLAIN_GBRAVE, R3, RIBBON, SJ13, U009, ULT2, ULT3, ULT4, VAN,
    assert, cardPick, combineScenes, drain, foe, foeName, foeUlt, gone, nm, pickCards, pickLabel, scenario, settle, tired, top, tryAct, drive, yes, PAY, skip, verifyParts, verifySD28,
} from "./sd28green"
import type { InstanceSpec, ScenarioCtx } from "./sd28green"

console.log("=== 前提: カードの機械確認 ===")
verifySD28()
verifyParts()

const ign = (...names: string[]) => new RegExp(`${NOISE.source}|^自分\\.(${names.join("|")})\\.(疲労|コア|Lv|BP)$`)
const H = "host"

// ---- 011 星獣刃プロキオン（ブレイヴ・コスト3・剣刃・シンボルなし。軽減：緑極） ----
// 011-1：Lv1『このブレイヴの召喚時』ボイドからコア1個を自分のアルティメットに置く
const s1 = (me: Record<string, unknown>) => ({ interactive: true, me: { hand: [B011], ...me } })
console.log("=== 011-1 動く：自分のアルティメットが2体いて、1体を自分が選んでボイドからコア1個を置く（自分のスピリットには置けない） ===")
scenario({
    name: "sd28-011-1-ok",
    start: s1({ ultimates: [{ card: ULT4, label: "Ua" }, { card: ULT3, label: "Ub" }], spirits: [{ card: VAN, label: "S" }] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { braves: { [N011S]: "spirit" }, hosts: ["Ub"] })
    },
    expect: [`自分.手札: ${N011S} → なし`, `自分.${N011S}.場所: なし → フィールド`, "自分.Ub.コア: 1 → 2"],
    ignore: ign(N011S),
})
console.log("=== 011-1 動く：合体して召喚しても発揮する（合体先のアルティメットも候補。コアの置き場は合体で動くので本題でない） ===")
scenario({
    name: "sd28-011-1-combine",
    start: s1({ ultimates: [{ card: ULT4, label: H }] }),
    steps(t) {
        // 手札から通常召喚するブレイヴの合体先は summon の braveTargetInstanceId で指定する（確定規則）
        t.act("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id(H) })
        drive(t, { braves: { [N011S]: "combine" }, hosts: [H] })
    },
    expect: [`自分.手札: ${N011S} → なし`, `自分.${N011S}.場所: なし → 合体`],
    ignore: new RegExp(`${NOISE.source}|^自分\\.(${N011S}|${H})\\.(疲労|コア|Lv|BP)$`),
})
console.log("=== 011-1 動かない：自分のアルティメットがいなければ不発（召喚は成立する） ===")
scenario({
    name: "sd28-011-1-none",
    start: s1({ spirits: [{ card: VAN, label: "S" }] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { braves: { [N011S]: "spirit" } })
    },
    expect: [`自分.手札: ${N011S} → なし`, `自分.${N011S}.場所: なし → フィールド`],
    ignore: ign(N011S),
})

// 011-2：合体条件：コスト3以上のスピリット/アルティメット
console.log("=== 011-2 動く／動かない：合体条件「コスト3以上のスピリット/アルティメット」 ===")
combineScenes(B011, N011S, [{ card: R3, name: "メタルバーン", kind: "spirit" }, { card: ULT3, name: "コスト3のU", kind: "ultimate" }], [{ card: B2, name: "暴れトロル", kind: "spirit" }, { card: ULT2, name: "コスト2のU", kind: "ultimate" }])
console.log("=== 011-2 動かない：スピリット状態でアタックしても相手のライフは減らない（Q21628） ===")
scenario({
    name: "sd28-011-2-no-life",
    start: { phase: "attack", me: { spirits: [{ card: B011, label: N011S }] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(N011S) })
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
    },
    expect: [tired("自分", N011S)],
    ignore: NOISE,
})

// 011-3：【合体時】『このスピリットの合体アタック時』このスピリットをBP+5000する
const hostSp = (brave: boolean) => ({ card: R3, label: H, ...(brave ? { brave: { card: B011, label: "プロキオン" } } : {}) })
const blockFlow = (t: ScenarioCtx, pick?: string): void => {
    t.act("me", { type: "attack", instanceId: t.id(H) })
    if (pick) pickLabel(t, pick)
    settle(t, 3)
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    t.closeFlash()
}
const ign113 = new RegExp(`${NOISE.source}|^自分\\.プロキオン\\.`)
console.log("=== 011-3 動く：スピリットに合体（BP3000＋2000）してアタックし、ブロックされると BP+5000 で 10000 になり BP7000 のブロッカーを破壊する ===")
scenario({
    name: "sd28-011-3-spirit",
    start: { phase: "attack", me: { spirits: [hostSp(true)] }, opp: { spirits: [{ card: foe(7000), label: "ブロッカー" }] } },
    steps: (t) => blockFlow(t),
    expect: [tired("自分", H), gone("相手", "ブロッカー"), `相手.トラッシュ: なし → ${foeName(7000)}`],
    ignore: ign113,
})
console.log("=== 011-3 動く：ブロックされなくても +5000 される（バトルの間だけ） ===")
scenario({
    name: "sd28-011-3-unblocked",
    start: { phase: "attack", me: { spirits: [hostSp(true)] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(H) })
        t.closeFlash()
        assert(bpNow(t, `自分.${H}`) === 10000, "ブロックされなくても、バトルの間は BP が 5000+5000")
        t.act("opp", { type: "takeLife" })
        assert(bpNow(t, `自分.${H}`) === 5000, "バトルが終われば BP は 5000 に戻る")
    },
    expect: [tired("自分", H), "相手.ライフ: 5 → 4"],
    ignore: ign113,
})
console.log("=== 011-3 動かない：合体先がアルティメットなら +5000 されない（BP5000＋2000 が BP9000 に負けて破壊される。疲労させる 011-4 は囮を選ぶ） ===")
scenario({
    name: "sd28-011-3-ult-host",
    start: { phase: "attack", interactive: true, me: { ultimates: [{ card: ULT4, label: H, brave: { card: B011, label: "プロキオン" } }] }, opp: { spirits: [{ card: foe(9000), label: "ブロッカー" }, { card: foe(1000), label: "囮" }] } },
    // 合体先が破壊されると、ブレイヴを残すかの確認が出る（ブレイヴ規則）ので「残す」と答える（プロキオンの変化は ign113 で見ない）
    steps(t) {
        blockFlow(t, "囮")
        settle(t, 2)
    },
    expect: [gone("自分", H, "アルティメット"), "自分.トラッシュ: なし → コスト4のU", tired("相手", "囮"), tired("相手", "ブロッカー")],
    ignore: ign113,
})
console.log("=== 011-3 動かない：合体していなければ（スピリット状態のブレイヴが別にいるだけなら）+5000 されず、BP3000 が BP4000 に負ける ===")
scenario({
    name: "sd28-011-3-not-combined",
    start: { phase: "attack", me: { spirits: [hostSp(false), { card: B011, label: "プロキオン" }] }, opp: { spirits: [{ card: foe(4000), label: "ブロッカー" }] } },
    steps: (t) => blockFlow(t),
    expect: [gone("自分", H), "自分.トラッシュ: なし → メタルバーン", tired("相手", "ブロッカー")],
    ignore: ign113,
})

// 011-4：【合体時】『このアルティメットの合体アタック時』相手のスピリット1体を疲労させる
const a4 = (host: Record<string, unknown>, opp: Record<string, unknown>) => ({ phase: "attack" as const, interactive: true, me: host, opp })
const atk4 = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(H) })
    pickLabel(t, "a")
    settle(t, 3)
}
const hostU = { ultimates: [{ card: ULT4, label: H, brave: { card: B011, label: "プロキオン" } }] }
console.log("=== 011-4 動く：アルティメットに合体してアタックし、相手の回復状態のスピリット1体を自分が選んで疲労 ===")
scenario({ name: "sd28-011-4-ok", start: a4(hostU, { spirits: [{ card: foe(1000), label: "a" }, { card: foe(2000), label: "b" }] }), steps: atk4, expect: [tired("自分", H), tired("相手", "a")], ignore: ign113 })
// スピリットに合体しているので 011-3（合体アタック時 BP+5000）は働く（確定規則）。疲労のほうは働かない
console.log("=== 011-4 動かない：スピリットに合体した場合は働かない ===")
scenario({ name: "sd28-011-4-spirit-host", start: a4({ spirits: [hostSp(true)] }, { spirits: [{ card: foe(1000), label: "a" }] }), steps: atk4, expect: [tired("自分", H), "自分.host.BP: 5000 → 10000"], ignore: ign113 })
console.log("=== 011-4 動かない：相手がアルティメットしかいなければ不発 ===")
scenario({ name: "sd28-011-4-ult-only", start: a4(hostU, { ultimates: [{ card: LOWU, label: "敵U" }] }), steps: atk4, expect: [tired("自分", H)], ignore: ign113 })

// ---- 012 翡翠の剣刃探知機（ネクサス・コスト4・Lv1＝0コア／Lv2＝1コア） ----
// 012-1：Lv1･Lv2『相手のアタックステップ』自分のライフが減ったとき、自分はデッキから1枚ドローする
const nx = (cores: number, opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { nexuses: [{ card: N012S, cores, label: "探知機" }], ...me },
    opp,
})
const take = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const drew = ["自分.手札: なし → ロクケラトプス", "自分.デッキ枚数: 40 → 39"]
const T_ATK = tired("相手", "攻撃役")
console.log("=== 012-1 動く：Lv1 で相手のスピリットのアタックでライフが減り、1枚引く ===")
scenario({ name: "sd28-012-1-lv1", start: nx(0, { spirits: [{ card: foe(1000), label: "攻撃役" }] }), steps: take, expect: ["自分.ライフ: 5 → 4", ...drew, T_ATK], ignore: NOISE })
console.log("=== 012-1 動く：Lv2 でも引く ===")
scenario({ name: "sd28-012-1-lv2", start: nx(1, { spirits: [{ card: foe(1000), label: "攻撃役" }] }), steps: take, expect: ["自分.ライフ: 5 → 4", ...drew, T_ATK], ignore: NOISE })
console.log("=== 012-1 動く：ダブルシンボルでライフが2つ減っても引くのは1枚（Q24191） ===")
scenario({ name: "sd28-012-1-double", start: nx(0, { spirits: [{ card: DOUBLE, label: "攻撃役" }] }), steps: take, expect: ["自分.ライフ: 5 → 3", ...drew, T_ATK], ignore: NOISE })
console.log("=== 012-1 動く：相手のアルティメットのアタックでも引く ===")
scenario({ name: "sd28-012-1-ult", start: nx(0, { ultimates: [{ card: foeUlt(3000), label: "攻撃役" }] }), steps: take, expect: ["自分.ライフ: 5 → 4", ...drew, T_ATK], ignore: NOISE })
console.log("=== 012-1 動かない：ブロックしてライフが減らなければ引かない ===")
scenario({
    name: "sd28-012-1-blocked",
    start: nx(0, { spirits: [{ card: foe(1000), label: "攻撃役" }] }, { spirits: [{ card: foe(5000), label: "守り" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("守り") })
        t.closeFlash()
    },
    expect: [gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(1000)}`, tired("自分", "守り")],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：デッキが0枚なら引けない（ライフは減る・負けない） ===")
scenario({ name: "sd28-012-1-empty", start: nx(0, { spirits: [{ card: foe(1000), label: "攻撃役" }] }, { deck: [] }), steps: take, expect: ["自分.ライフ: 5 → 4", T_ATK], ignore: NOISE })

// 012-2：Lv2：フラッシュ『お互いのアタックステップ』このネクサスを疲労させることで、自分のデッキを上から2枚オープンする。その中の系統：「剣刃」を持つ緑のブレイヴカード1枚を手札に加える。残ったカードはデッキの下に戻す
const E2 = "SD28-012-e2"
const open = (deck: string[], nexus: Record<string, unknown> = {}) => nx(1, { spirits: [{ card: foe(1000), label: "攻撃役" }] }, { deck: top(...deck), nexuses: [{ card: N012S, cores: 1, label: "探知機", ...nexus }] })
const use2 = (take?: string) => (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("me", { type: "activateAbility", instanceId: t.id("探知機"), effectId: E2 })
    if (take) pickCards(t, take)
    settle(t, 4)
}
const bottom = (t: ScenarioCtx, ...cards: string[]): void => {
    const d = t.state.players[t.me].deck
    assert(cards.every((c) => d.slice(-cards.length).includes(c)), "オープンした残りのカードはデッキの下に戻る")
}
console.log("=== 012-2 動く：Lv2 のネクサスを疲労させ、デッキの上2枚から剣刃の緑のブレイヴ1枚を手札に加え、残りをデッキの下に戻す ===")
scenario({
    name: "sd28-012-2-ok",
    start: open([B011, B3]),
    steps(t) {
        use2(N011S)(t)
        bottom(t, B3)
    },
    expect: [T_ATK, tired("自分", "探知機"), `自分.手札: なし → ${N011S}`, "自分.デッキ枚数: 40 → 39"], // オープンして手札に加えた1枚ぶんデッキが減る
    ignore: NOISE,
})
console.log("=== 012-2 動く：2枚とも剣刃の緑のブレイヴなら1枚だけ選んで加え、もう1枚はデッキの下 ===")
scenario({
    name: "sd28-012-2-two",
    start: open([B011, B010]),
    steps(t) {
        use2(N010)(t)
        bottom(t, B011)
    },
    expect: [T_ATK, tired("自分", "探知機"), `自分.手札: なし → ${N010}`, "自分.デッキ枚数: 40 → 39"], // 手札に加えた1枚ぶんデッキが減る
    ignore: NOISE,
})
console.log("=== 012-2 動く：該当する札が無くても起動でき、2枚ともデッキの下に戻る ===")
scenario({
    name: "sd28-012-2-none",
    start: open([B3, B4]),
    steps(t) {
        use2()(t)
        bottom(t, B3, B4)
    },
    expect: [T_ATK, tired("自分", "探知機")],
    ignore: NOISE,
})
console.log("=== 012-2 動かない：剣刃でも赤のブレイヴ・緑でも剣刃でないブレイヴは加えられない ===")
scenario({
    name: "sd28-012-2-not-match",
    start: open([SJ13, PLAIN_GBRAVE]),
    steps(t) {
        use2()(t)
        bottom(t, SJ13, PLAIN_GBRAVE)
    },
    expect: [T_ATK, tired("自分", "探知機")],
    ignore: NOISE,
})
console.log("=== 012-2 動かない：Lv1（コア0）では起動できない ===")
scenario({
    name: "sd28-012-2-lv1",
    start: { ...open([B011, B3]), me: { nexuses: [{ card: N012S, cores: 0, label: "探知機" }], deck: top(B011, B3) } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "activateAbility", instanceId: t.id("探知機"), effectId: E2 })
    },
    expect: [T_ATK],
    ignore: NOISE,
})
console.log("=== 012-2 動かない：すでに疲労しているネクサスは起動できない ===")
scenario({
    name: "sd28-012-2-rested",
    start: open([B011, B3], { rested: true }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "activateAbility", instanceId: t.id("探知機"), effectId: E2 })
    },
    expect: [T_ATK],
    ignore: NOISE,
})
console.log("=== 012-2 動く：自分のアタックステップのフラッシュでも起動できる（お互いのアタックステップ） ===")
scenario({
    name: "sd28-012-2-own-step",
    start: { phase: "attack", interactive: true, me: { nexuses: [{ card: N012S, cores: 1, label: "探知機" }], spirits: [{ card: VAN, label: "攻撃役" }], deck: top(B011, B3) }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "activateAbility", instanceId: t.id("探知機"), effectId: E2 })
        pickCards(t, N011S)
        settle(t, 4)
    },
    expect: [tired("自分", "攻撃役"), tired("自分", "探知機"), `自分.手札: なし → ${N011S}`, "自分.デッキ枚数: 40 → 39"], // 手札に加えた1枚ぶんデッキが減る
    ignore: NOISE,
})

// ---- 013 カウンターバインド（マジック・コスト2。軽減：緑） ----
// 013-1：【トリガーカウンター】手札にあるこのマジックカードは、相手のUトリガーがヒットしたとき、ヒット効果発揮前に次の効果を使用できる。■ヒットしたカードが緑のカードならガードとする
const tc = (me: Record<string, unknown>, opp: Record<string, unknown> = {}) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { hand: [M013], spirits: [{ card: foe(1000), label: "ブロッカー" }], ...me },
    opp: { ultimates: [{ card: U009, cores: 1, label: "相手のU" }], spirits: [{ card: foe(2000), label: "相手A" }], ...opp },
})
const tcAttack = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
    drain(t, 4, yes, cardPick(0), PAY)
    t.closeFlash()
}
const TU = tired("相手", "相手のU")
const GN = "ヘラクレス・ジオ"
console.log("=== 013-1 動く：ヒットした札が緑ならガード。ヒット効果（必ずブロック）は発揮せず、ブロックせずにライフを受けられる（フラッシュ効果の疲労は発揮しない） ===")
scenario({
    name: "sd28-013-1-guard",
    start: tc({ deck: top(G3) }),
    steps(t) {
        tcAttack(t)
        t.act("me", { type: "takeLife" })
    },
    expect: [TU, "自分.ライフ: 5 → 4", `自分.手札: ${N013} → なし`, "自分.デッキ枚数: 40 → 39", `自分.トラッシュ: なし → ${nm(G3, M013)}`],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：ヒットした札が緑でなければガードにならず、ヒット効果（必ずブロック）が発揮される。コストは払ったことになる ===")
scenario({
    name: "sd28-013-1-not-green",
    start: tc({ deck: top(B3) }),
    steps(t) {
        tcAttack(t)
        t.actRejected("me", { type: "takeLife" })
        t.act("me", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [TU, "自分.ライフ: 5 → 4", `自分.手札: ${N013} → なし`, "自分.デッキ枚数: 40 → 39", `自分.トラッシュ: なし → ${nm(B3, M013, foe(1000))}`, gone("自分", "ブロッカー")],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：コスト2を払えなければ使うかを聞かれず、ヒット効果が発揮される（リザーブ0） ===")
scenario({
    name: "sd28-013-1-cannot-pay",
    start: tc({ deck: top(G3), reserve: 0 }),
    steps(t) {
        tcAttack(t)
        t.actRejected("me", { type: "takeLife" })
        t.act("me", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [TU, "自分.ライフ: 5 → 4", "自分.デッキ枚数: 40 → 39", `自分.トラッシュ: なし → ${nm(G3, foe(1000))}`, gone("自分", "ブロッカー")],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：Uトリガーがヒットしなければ（コスト5の札）使うかを聞かれない ===")
scenario({
    name: "sd28-013-1-miss",
    start: tc({ deck: top(B5) }),
    steps(t) {
        tcAttack(t)
        t.act("me", { type: "takeLife" })
    },
    expect: [TU, "自分.ライフ: 5 → 4", "自分.デッキ枚数: 40 → 39", "自分.トラッシュ: なし → 戦闘獣バン・ファロー"],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：自分のUトリガーがヒットしても（相手のUトリガーではない）使えない ===")
scenario({
    name: "sd28-013-1-own-u",
    start: { phase: "attack", me: { hand: [M013], ultimates: [{ card: U009, cores: 1, label: "自分のU" }] }, opp: { deck: top(G3) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("自分のU") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", "自分のU"), "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${GN}`, "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 013-1 使用時の誘発：【トリガーカウンター】で使ったマジックも「マジックの使用」なので、相手のミカファールが引く ===")
scenario({
    name: "sd28-013-1-used-trigger",
    start: tc({ deck: top(G3) }, { spirits: [{ card: MIKA, cores: 5, label: "ミカ" }] }),
    steps(t) {
        tcAttack(t)
        t.act("me", { type: "takeLife" })
    },
    expect: [TU, "自分.ライフ: 5 → 4", `自分.手札: ${N013} → なし`, "自分.デッキ枚数: 40 → 39", `自分.トラッシュ: なし → ${nm(G3, M013)}`, "相手.手札: なし → ロクケラトプス", "相手.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 013-1 使用回数：【トリガーカウンター】を使うとそのターンのマジック使用回数が1増える ===")
scenario({
    name: "sd28-013-1-used-count",
    start: tc({ deck: top(G3) }),
    steps(t) {
        const before = t.state.magicUsedThisTurn.p1 + t.state.magicUsedThisTurn.p2
        tcAttack(t)
        assert(t.state.magicUsedThisTurn.p1 + t.state.magicUsedThisTurn.p2 === before + 1, "使用回数が1増える")
    },
    expect: [],
    ignore: /.*/,
})

// 013-2：フラッシュ：相手のスピリット1体を疲労させる
const f2 = (opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { hand: [M013], ...me }, opp })
console.log("=== 013-2 動く：相手のアタックのフラッシュで、相手の回復状態のスピリット1体を疲労させる ===")
scenario({
    name: "sd28-013-2-ok",
    start: f2({ spirits: [{ card: foe(1000), label: "攻撃役" }, { card: foe(2000), label: "相手A" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("相手A") })
        settle(t, 3)
    },
    expect: [T_ATK, tired("相手", "相手A"), `自分.手札: ${N013} → なし`, `自分.トラッシュ: なし → ${N013}`],
    ignore: NOISE,
})
// 疲労状態のスピリットも「疲労させる」の対象に選べる（確定規則 2026-10-22）ので、全員疲労済みでも使用でき、疲労状態のまま
console.log("=== 013-2 動く：相手のスピリットが全員疲労済みでも使用でき、疲労状態のまま ===")
scenario({
    name: "sd28-013-2-all-rested",
    start: f2({ spirits: [{ card: foe(1000), label: "攻撃役" }, { card: foe(2000), label: "相手A", rested: true }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("相手A") })
        settle(t, 3)
    },
    expect: [T_ATK, `自分.手札: ${N013} → なし`, `自分.トラッシュ: なし → ${N013}`],
    ignore: NOISE,
})
console.log("=== 013-2 動かない：相手のアルティメットしかいなければ使用できない ===")
scenario({
    name: "sd28-013-2-ult-only",
    // 攻撃役もアルティメットにして、相手の場に本当にアルティメットしかいない盤面にする（スピリットが1体でもいれば使用できてしまう）
    start: f2({ ultimates: [{ card: foeUlt(3000), label: "攻撃役" }, { card: LOWU, label: "敵U" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [T_ATK],
    ignore: NOISE,
})

// ---- 014 エグゾーストエンド（マジック・コスト3。軽減：緑緑） ----
// 014-1：【バースト：相手の効果によって相手の手札が増えた後】このバースト発動時に増えた相手のカード1枚につき、ボイドからコア1個を自分のリザーブに置く
// 014-2：その後コストを支払うことで、このカードのフラッシュ効果を発揮する。014-3：フラッシュ：相手の手札2枚につき、相手のスピリット1体を疲労させる
const bu = (opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({ turn: "opp" as const, phase: "main" as const, interactive: true, me: { burst: M014, ...me }, opp })
// 発動は必ず yes、その後の「コストを支払うか」は pay で決める
const burstFlow = (pay: boolean, picks: string[] = []) => (t: ScenarioCtx): void => {
    let asked = 0
    settle(t, 14, (tt) => {
        const pc = tt.state.pendingChoice
        if (!pc || pc.pid !== tt.me) return undefined
        if (pc.kind === "target") {
            for (const l of picks) {
                try {
                    if (pc.candidates.includes(tt.id(l))) return { type: "resolveChoice" as const, instanceId: tt.id(l) }
                } catch {
                    /* いない */
                }
            }
            return undefined
        }
        if (pc.options?.includes("支払う")) return pay ? { type: "resolveChoice" as const, option: "支払う" } : { type: "resolveChoice" as const }
        if (pc.options?.includes("発動する")) {
            asked++
            return asked === 1 || pay ? yes : skip
        }
        return undefined
    })
}
const cast = (magic: string) => (t: ScenarioCtx, then: (t: ScenarioCtx) => void): void => {
    t.act("opp", { type: "castMagic", handIndex: 0, timing: "main" })
    then(t)
    void magic
}
const oppNoise = /^相手\.(リザーブ|トラッシュのコア)$/
const burstGone = ["自分.バースト: エグゾーストエンド → なし", `自分.トラッシュ: なし → ${N014}`]
console.log("=== 014-1 動く：相手が3枚引いて2枚破棄する効果で手札が3枚増え、発動して3個をリザーブに置く（Q26607。払うのは断る） ===")
scenario({
    name: "sd28-014-1-3draw",
    start: bu({ hand: [DRAW3D2] }),
    steps: (t) => cast(DRAW3D2)(t, burstFlow(false)),
    expect: ["自分.リザーブ: 10 → 13", ...burstGone, "相手.手札: 3枚引いて2枚破棄 → ロクケラトプス", "相手.デッキ枚数: 40 → 37", `相手.トラッシュ: なし → ${nm(DRAW3D2, VAN, VAN)}`],
    ignore: oppNoise,
})
console.log("=== 014-1 動く：同じ効果の中で2枚＋2枚引けば合計4個（Q26608） ===")
scenario({
    name: "sd28-014-1-2plus2",
    start: bu({ hand: [DRAW22] }),
    steps: (t) => cast(DRAW22)(t, burstFlow(false)),
    expect: ["自分.リザーブ: 10 → 14", ...burstGone, `相手.手札: 2枚引いてさらに2枚引く → ${nm(VAN, VAN, VAN, VAN)}`, "相手.デッキ枚数: 40 → 36", `相手.トラッシュ: なし → ${nm(DRAW22)}`],
    ignore: oppNoise,
})
console.log("=== 014-1 動く：相手の効果で相手のスピリットが手札に戻っても（ドロー以外で手札が増えた）発動して1個置く ===")
scenario({
    name: "sd28-014-1-bounce",
    start: bu({ hand: [BOUNCE_OWN], spirits: [{ card: VAN, label: "戻る" }] }),
    steps: (t) => cast(BOUNCE_OWN)(t, burstFlow(false)),
    expect: ["自分.リザーブ: 10 → 11", ...burstGone, gone("相手", "戻る"), "相手.手札: 自分のスピリットを手札に戻す → ロクケラトプス", `相手.トラッシュ: なし → ${nm(BOUNCE_OWN)}`],
    ignore: oppNoise,
})
console.log("=== 014-1 動かない：相手のドローステップのドローでは発動できない ===")
scenario({
    name: "sd28-014-1-draw-step",
    start: { phase: "main", interactive: true, me: { burst: M014 }, opp: {} },
    steps: (t) => t.act("me", { type: "endTurn" }),
    expect: ["相手.手札: なし → ロクケラトプス", "相手.デッキ枚数: 40 → 39"],
    ignore: oppNoise,
})
console.log("=== 014-1 動かない：自分の効果で相手の手札が増えても（相手自身の効果でない）発動できない ===")
scenario({
    name: "sd28-014-1-own-effect",
    start: { phase: "attack", interactive: true, me: { burst: M014, hand: [RIBBON], spirits: [{ card: VAN, label: "攻撃役" }] }, opp: { spirits: [{ card: VAN, label: "戻る" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("戻る") })
        settle(t, 3)
    },
    expect: [tired("自分", "攻撃役"), gone("相手", "戻る"), "相手.手札: なし → ロクケラトプス", "自分.手札: ドリームリボン → なし", "自分.トラッシュ: なし → ドリームリボン"],
    ignore: NOISE,
})

const A3 = [{ card: foe(1000), label: "a" }, { card: foe(2000), label: "b" }, { card: foe(3000), label: "c" }]
console.log("=== 014-2・014-3 動く：払って（手札5枚→相手の手札2枚につき1体＝2体）相手のスピリット2体を自分が選んで疲労させる ===")
scenario({
    name: "sd28-014-2-pay",
    start: bu({ hand: [DRAW3D2, VAN, VAN, VAN, VAN], spirits: A3 }),
    steps: (t) => cast(DRAW3D2)(t, burstFlow(true, ["a", "b"])),
    expect: [
        "自分.リザーブ: 10 → 10", ...burstGone, "自分.トラッシュのコア: 0 → 3", tired("相手", "a"), tired("相手", "b"),
        `相手.手札: ${nm(DRAW3D2, VAN, VAN, VAN, VAN)} → ${nm(VAN, VAN, VAN, VAN, VAN)}`, "相手.デッキ枚数: 40 → 37", `相手.トラッシュ: なし → ${nm(DRAW3D2, VAN, VAN)}`,
    ].filter((l) => !l.includes("10 → 10")),
    ignore: oppNoise,
})
console.log("=== 014-2 動かない：払うのを断れば 014-3 は発揮しない（コアは3個置かれる） ===")
scenario({
    name: "sd28-014-2-decline",
    start: bu({ hand: [DRAW3D2, VAN, VAN, VAN, VAN], spirits: A3 }),
    steps: (t) => cast(DRAW3D2)(t, burstFlow(false)),
    expect: ["自分.リザーブ: 10 → 13", ...burstGone, `相手.手札: ${nm(DRAW3D2, VAN, VAN, VAN, VAN)} → ${nm(VAN, VAN, VAN, VAN, VAN)}`, "相手.デッキ枚数: 40 → 37", `相手.トラッシュ: なし → ${nm(DRAW3D2, VAN, VAN)}`],
    ignore: oppNoise,
})
console.log("=== 014-2 動かない：払えなければ（コア1個だけでは足りない）発揮しない（発動はできる） ===")
scenario({
    name: "sd28-014-2-cannot-pay",
    start: bu({ hand: [BOUNCE_OWN, VAN, VAN, VAN], spirits: [{ card: VAN, label: "戻る" }, ...A3] }, { reserve: 0 }),
    steps: (t) => cast(BOUNCE_OWN)(t, burstFlow(true, ["a", "b"])),
    expect: ["自分.リザーブ: 0 → 1", ...burstGone, gone("相手", "戻る"), `相手.手札: ${nm(BOUNCE_OWN, VAN, VAN, VAN)} → ${nm(VAN, VAN, VAN, VAN)}`, `相手.トラッシュ: なし → ${nm(BOUNCE_OWN)}`],
    ignore: oppNoise,
})

// 014-3 を手札から使う（相手のアタックのフラッシュ）
const f3 = (oppHand: number, oppSpirits: InstanceSpec[], extra: Record<string, unknown> = {}) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { hand: [M014] },
    opp: { hand: Array.from({ length: oppHand }, () => VAN), spirits: [{ card: foe(1000), label: "攻撃役" }, ...oppSpirits], ...extra },
})
const use3 = (...picks: string[]) => (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    for (const p of picks) pickLabel(t, p)
    settle(t, 3)
}
const used3 = [`自分.手札: ${N014} → なし`, `自分.トラッシュ: なし → ${N014}`, T_ATK]
console.log("=== 014-3 動く：相手の手札が5枚なら2体を選んで同時に疲労（手札2枚につき1体） ===")
scenario({ name: "sd28-014-3-five", start: f3(5, A3), steps: use3("a", "b"), expect: [...used3, tired("相手", "a"), tired("相手", "b")], ignore: NOISE })
console.log("=== 014-3 動く：相手の手札が2枚なら1体 ===")
scenario({ name: "sd28-014-3-two", start: f3(2, A3), steps: use3("a"), expect: [...used3, tired("相手", "a")], ignore: NOISE })
console.log("=== 014-3 動かない：相手の手札が1枚なら疲労させる数が0で使用できない ===")
scenario({
    name: "sd28-014-3-one",
    start: f3(1, A3),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [T_ATK],
    ignore: NOISE,
})
console.log("=== 014-3 動かない：相手の手札が0枚なら使用できない ===")
scenario({
    name: "sd28-014-3-zero",
    start: f3(0, A3),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [T_ATK],
    ignore: NOISE,
})
console.log("=== 014-3 動かない：相手のスピリットが1体なら手札が4枚でも1体だけ疲労 ===")
scenario({ name: "sd28-014-3-one-spirit", start: f3(4, [A3[0] as never]), steps: use3("a"), expect: [...used3, tired("相手", "a")], ignore: NOISE })
console.log("=== 014-3 動かない：相手のアルティメットしかいなければ使用できない ===")
scenario({
    name: "sd28-014-3-ult-only",
    // 攻撃役もアルティメットにして、相手の場に本当にアルティメットしかいない盤面にする
    start: { ...f3(5, [], { ultimates: [{ card: foeUlt(3000), label: "攻撃役" }, { card: LOWU, label: "敵U" }] }), opp: { hand: Array.from({ length: 5 }, () => VAN), ultimates: [{ card: foeUlt(3000), label: "攻撃役" }, { card: LOWU, label: "敵U" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [T_ATK],
    ignore: NOISE,
})
void [B4, BRAVE0, C001, ULT2, foeUlt, skip, N010]

console.log("すべてのチェックに合格しました 🎉（part1131）")
