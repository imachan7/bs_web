// smoke パート1132（SD28 緑 015・X01・X02：処理順の表 SD28_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import {
    B5, BURST_D, BX02, FLAME, G1, GREEN_NEXUS, KARA_U, LOWU, M015, N009, N015, NOISE, NX01, NX02, R3, UG4, UG5, ULT3, ULT4, ULT5, ULT_BRAVE, UX01, KARA_U5, U009S, U_DRAW, U_HIT5, VAN,
    assert, combineScenes, drive, foe, foeName, foeUlt, gone, nm, pickLabel, scenario, settle, tired, top, tryAct, uScene, verifyParts, verifySD28, B3, B7, cardOfCost, yes, skip,
} from "./sd28green"
import type { ScenarioCtx } from "./sd28green"

console.log("=== 前提: カードの機械確認 ===")
verifySD28()
verifyParts()

const ign = (...names: string[]) => new RegExp(`${NOISE.source}|^自分\\.(${names.join("|")})\\.(疲労|コア|Lv|BP)$`)
const T_ATK = tired("相手", "攻撃役")

// ---- 015 アルティメットゲイン（マジック・コスト5。軽減：緑緑極） ----
// 015-1：フラッシュ：自分の合体アルティメットすべてを回復させる
const f15 = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { hand: [M015], ...me }, opp: { spirits: [{ card: foe(1000), label: "攻撃役" }] } })
const cast15 = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    settle(t, 3)
    t.closeFlash()
}
const used = [`自分.手札: ${N015} → なし`, `自分.トラッシュ: なし → ${N015}`, T_ATK]
const uc = (label: string, card: string, rested: boolean, brave: boolean) => ({ card, label, rested, ...(brave ? { brave: { card: ULT_BRAVE, label: `${label}の合体役` } } : {}) })
console.log("=== 015-1 動く：疲労状態の合体アルティメット2体が、フラッシュで同時に回復する ===")
scenario({
    name: "sd28-015-1-two",
    start: f15({ ultimates: [uc("UA", ULT4, true, true), uc("UB", ULT3, true, true)] }),
    steps: cast15,
    expect: [...used, tired("自分", "UA").replace("false → true", "true → false"), tired("自分", "UB").replace("false → true", "true → false")],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：合体していないアルティメットは回復しない（疲労状態のまま） ===")
scenario({
    name: "sd28-015-1-not-combined",
    start: f15({ ultimates: [uc("UA", ULT4, true, true), uc("UC", ULT3, true, false)] }),
    steps: cast15,
    expect: [...used, tired("自分", "UA").replace("false → true", "true → false")],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：もともと回復状態の合体アルティメットはそのまま ===")
scenario({ name: "sd28-015-1-already", start: f15({ ultimates: [uc("UA", ULT4, false, true)] }), steps: cast15, expect: used, ignore: NOISE })
console.log("=== 015-1 動く：合体アルティメットがいなくても使用できる（何も起きない） ===")
scenario({ name: "sd28-015-1-none", start: f15({ spirits: [{ card: VAN, label: "S", rested: true }] }), steps: cast15, expect: used, ignore: NOISE })
console.log("=== 015-1 動かない：疲労状態のスピリット（合体スピリット含む）は回復しない（アルティメットだけ） ===")
scenario({
    name: "sd28-015-1-spirit",
    start: f15({ spirits: [{ card: R3, label: "S", rested: true, brave: { card: ULT_BRAVE, label: "合体役" } }] }),
    steps: cast15,
    expect: used,
    ignore: NOISE,
})

// 015-2：このターンの間、この効果で回復したアルティメットすべてのUトリガーは発揮しない
const UDN = "Uと引くU"
console.log("=== 015-2 動く：015-1 で回復したアルティメットは、そのターンのアタック時のUトリガーを行わない（引く効果は発揮する）。もともと回復状態だった合体アルティメットのUトリガーは行う ===")
scenario({
    name: "sd28-015-2-suppress",
    start: {
        phase: "attack", interactive: true,
        me: { hand: [M015], ultimates: [{ card: LOWU, label: "X" }, uc("UA", U_DRAW, true, true), uc("UB", U_DRAW, false, true)] },
        opp: { life: 5 },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id("UB") })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id("UA") })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
    },
    expect: [
        tired("自分", "X"), tired("自分", "UB"), `自分.手札: ${N015} → ${nm(VAN, VAN)}`, "自分.デッキ枚数: 40 → 38", `自分.トラッシュ: なし → ${N015}`,
        "相手.ライフ: 5 → 2", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(VAN)}`,
    ],
    ignore: NOISE,
})

// ---- X01 アルティメット・ウシワカ（アルティメット・コスト5・新生/殻人・Lv3＝1コア BP9000／Lv4＝3コア BP13000／Lv5＝4コア BP18000） ----
// X01-1：【召喚条件：自分の緑スピリット/アルティメット1体以上】
console.log("=== X01-1 動く：緑のスピリット（コア1個を支払いに使う）で召喚できる ===")
scenario({
    name: "sd28-X01-1-spirit",
    start: { me: { spirits: [{ card: G1, label: "緑" }], hand: [UX01], reserve: 4 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("緑"), count: 1 }] }),
    expect: [`自分.手札: ${NX01} → なし`, `自分.${NX01}.場所: なし → アルティメット`, "自分.緑.場所: フィールド → なし", "自分.トラッシュ: なし → フライングミラージュ"],
    ignore: ign(NX01),
})
console.log("=== X01-1 動く：緑のアルティメットだけでも召喚できる（「スピリット/アルティメット」） ===")
scenario({
    name: "sd28-X01-1-ult",
    start: { me: { ultimates: [{ card: UG4, label: "緑U" }], hand: [UX01] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${NX01} → なし`, `自分.${NX01}.場所: なし → アルティメット`],
    ignore: ign(NX01),
})
console.log("=== X01-1 動かない：緑でないスピリットだけでは召喚できない ===")
scenario({ name: "sd28-X01-1-red", start: { me: { spirits: [{ card: VAN }], hand: [UX01] } }, steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }), expect: [] })
console.log("=== X01-1 動かない：緑のネクサスだけでは召喚できない ===")
scenario({ name: "sd28-X01-1-nexus", start: { me: { nexuses: [{ card: GREEN_NEXUS, cores: 0 }], hand: [UX01] } }, steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }), expect: [] })
console.log("=== X01-1 動かない：緑でないアルティメットだけでは召喚できない ===")
scenario({ name: "sd28-X01-1-red-ult", start: { me: { ultimates: [{ card: LOWU }], hand: [UX01] } }, steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }), expect: [] })

// X01-2：【バースト：相手による自分のスピリット/アルティメット破壊後】相手のスピリット2体か、相手のアルティメット1体を疲労させる。この効果発揮後、このアルティメットカードを召喚する
const NG = "フライングミラージュ"
const x2 = (me: Record<string, unknown>, opp: Record<string, unknown> = {}) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { burst: UX01, spirits: [{ card: VAN, label: "守り" }, { card: G1, label: "緑" }], ...me },
    opp: { spirits: [{ card: foe(5000), label: "攻撃役" }, { card: foe(1000), label: "s1" }, { card: foe(2000), label: "s2" }], ultimates: [{ card: foeUlt(3000), label: "敵U" }], ...opp },
})
// mode：0＝相手のスピリット2体／1＝相手のアルティメット1体（選択肢の順で答える）
const burstFlow = (mode: 0 | 1, blocker = "守り") => (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(blocker) })
    t.closeFlash()
    settle(t, 14, (tt) => {
        const pc = tt.state.pendingChoice
        if (!pc) return undefined
        if (pc.kind === "target") {
            for (const l of mode === 0 ? ["s1", "s2"] : ["敵U"]) {
                try {
                    if (pc.candidates.includes(tt.id(l))) return { type: "resolveChoice" as const, instanceId: tt.id(l) }
                } catch {
                    /* いない */
                }
            }
            return undefined
        }
        if (pc.options && !pc.options.includes("発動する") && !pc.options[0]?.startsWith("コア") && pc.options.length > 1) return { type: "resolveChoice" as const, option: (pc.options[mode] ?? pc.options[0]) as string }
        return undefined
    })
}
const burstLines = (extraTrash: string[] = []) => ["自分.バースト: アルティメット・ウシワカ → なし", gone("自分", "守り"), `自分.トラッシュ: なし → ${nm(VAN, ...extraTrash)}`, T_ATK]
const ignX = ign(NX01)
console.log("=== X01-2 動く：相手のアタックで自分のスピリットが破壊され、発動して相手のスピリット2体を疲労、その後ウシワカを召喚する（緑のスピリットが残っているので条件成立） ===")
scenario({
    name: "sd28-X01-2-two",
    start: x2({}),
    steps: burstFlow(0),
    expect: [...burstLines(), tired("相手", "s1"), tired("相手", "s2"), `自分.${NX01}.場所: なし → アルティメット`],
    ignore: ignX,
})
console.log("=== X01-2 動く：相手のアルティメット1体を疲労させる方も選べる ===")
scenario({
    name: "sd28-X01-2-ult",
    start: x2({}),
    steps: burstFlow(1),
    expect: [...burstLines(), tired("相手", "敵U"), `自分.${NX01}.場所: なし → アルティメット`],
    ignore: ignX,
})
console.log("=== X01-2 動く：バトルで自分のアルティメットが破壊された後でも発動する ===")
scenario({
    name: "sd28-X01-2-ult-destroyed",
    start: x2({ ultimates: [{ card: LOWU, label: "守りU" }], spirits: [{ card: G1, label: "緑" }] }),
    steps: burstFlow(0, "守りU"),
    expect: ["自分.バースト: アルティメット・ウシワカ → なし", gone("自分", "守りU", "アルティメット"), `自分.トラッシュ: なし → ${nm(LOWU)}`, T_ATK, tired("相手", "s1"), tired("相手", "s2"), `自分.${NX01}.場所: なし → アルティメット`],
    ignore: ignX,
})
console.log("=== X01-2 動かない：召喚条件（緑のスピリット/アルティメット）を満たさなければ疲労はさせるが召喚されず、バーストとしてトラッシュへ ===")
scenario({
    name: "sd28-X01-2-cond-fail",
    start: x2({ spirits: [{ card: VAN, label: "守り" }] }),
    steps: burstFlow(0),
    expect: [...burstLines([UX01]), tired("相手", "s1"), tired("相手", "s2")],
    ignore: ignX,
})
console.log("=== X01-2 動く：疲労させる相手がいなくても（相手のスピリットが全員疲労済み）、効果を発揮したものとして召喚する（2026-11-28 ユーザー回答） ===")
scenario({
    name: "sd28-X01-2-no-target",
    start: x2({}, { spirits: [{ card: foe(5000), label: "攻撃役" }, { card: foe(1000), label: "s1", rested: true }], ultimates: [] }),
    steps: burstFlow(0),
    expect: [...burstLines(), `自分.${NX01}.場所: なし → アルティメット`],
    ignore: ignX,
})
console.log("=== X01-2 動かない：自分の効果（自分のマジック）で自分のスピリットを破壊しても発動しない ===")
scenario({
    name: "sd28-X01-2-own-effect",
    start: { phase: "attack", interactive: true, me: { burst: UX01, hand: [FLAME], spirits: [{ card: VAN, label: "攻撃役" }, { card: G1, label: "守り" }] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("守り") })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
    },
    expect: [tired("自分", "攻撃役"), gone("自分", "守り"), `自分.トラッシュ: なし → ${nm(G1, FLAME)}`, "自分.手札: フレイムサイクロン → なし", "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// X01-3：【Uトリガー】Lv4･Lv5『このアルティメットのバトル時』Uトリガーがヒットしたとき、バトル終了時、このアルティメットを手札に戻すことで、自分のアルティメット1体を回復させる
const x3 = (cores: number, deck: string[], me: Record<string, unknown> = {}, opp: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { ultimates: [{ card: UX01, cores, label: "X" }, { card: LOWU, label: "B", rested: true }], ...me },
    opp: { deck: top(...deck), ...opp },
})
const flow3 = (confirm = true) => (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id("X") })
    settle(t, 6, (tt) => {
        const pc = tt.state.pendingChoice
        if (pc?.options?.includes("発動する") && !confirm) return { type: "resolveChoice" as const }
        if (pc?.kind === "target") {
            try {
                if (pc.candidates.includes(tt.id("B"))) return { type: "resolveChoice" as const, instanceId: tt.id("B") }
            } catch {
                /* いない */
            }
        }
        return undefined
    })
    t.closeFlash()
    tryAct(t, "opp", { type: "takeLife" })
    settle(t, 6, (tt) => {
        const pc = tt.state.pendingChoice
        if (pc?.options?.includes("発動する") && !confirm) return { type: "resolveChoice" as const }
        if (pc?.kind === "target") {
            try {
                if (pc.candidates.includes(tt.id("B"))) return { type: "resolveChoice" as const, instanceId: tt.id("B") }
            } catch {
                /* いない */
            }
        }
        return undefined
    })
}
const m3 = (card: string, n = 1) => [`相手.デッキ枚数: 40 → ${40 - n}`, `相手.トラッシュ: なし → ${nm(card)}`]
console.log("=== X01-3 動く：Lv4 でアタックしコスト4以下の札でヒット。バトル終了時にこのアルティメットを手札に戻し、自分のアルティメット（疲労状態の B）を回復させる（ブロックされなくても） ===")
scenario({
    name: "sd28-X01-3-ok",
    start: x3(3, [B3]),
    steps: flow3(),
    expect: [gone("自分", "X", "アルティメット"), `自分.手札: なし → ${NX01}`, "自分.B.疲労: true → false", ...m3(B3), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：コスト5の札ではヒットしない（同じはヒットしない） ===")
scenario({ name: "sd28-X01-3-miss", start: x3(3, [B5]), steps: flow3(), expect: [tired("自分", "X"), ...m3(B5), "相手.ライフ: 5 → 4"], ignore: NOISE })
console.log("=== X01-3 動かない：Lv3 では行わない ===")
scenario({ name: "sd28-X01-3-lv3", start: x3(1, [B3]), steps: flow3(), expect: [tired("自分", "X"), "相手.ライフ: 5 → 4"], ignore: NOISE })
console.log("=== X01-3 動かない：確認を断れば手札に戻さず、回復もしない ===")
scenario({ name: "sd28-X01-3-decline", start: x3(3, [B3]), steps: flow3(false), expect: [tired("自分", "X"), ...m3(B3), "相手.ライフ: 5 → 4"], ignore: NOISE })
console.log("=== X01-3 動く：自分のアルティメットがこれ1体だけでも（Q19745）、疲労状態なら戻して発揮できる ===")
scenario({
    name: "sd28-X01-3-alone",
    start: { ...x3(3, [B3]), me: { ultimates: [{ card: UX01, cores: 3, label: "X" }] } },
    steps: flow3(),
    expect: [gone("自分", "X", "アルティメット"), `自分.手札: なし → ${NX01}`, ...m3(B3), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：バトル終了時にこのアルティメットが破壊されていれば発揮しない ===")
scenario({
    name: "sd28-X01-3-destroyed",
    start: x3(3, [B3], {}, { spirits: [{ card: foe(20000), label: "ブロッカー" }] }),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        settle(t, 4)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
        settle(t, 4)
    },
    expect: [gone("自分", "X", "アルティメット"), `自分.トラッシュ: なし → ${nm(UX01)}`, tired("相手", "ブロッカー"), ...m3(B3)],
    ignore: NOISE,
})

// ---- X02 地球神剣ガイアノホコ（ブレイヴ・コスト5・剣刃・シンボル緑） ----
// X02-1：手札にあるこのカードは、自分のアルティメットが召喚されたとき、コストを支払わずに召喚できる
const sx = (me: Record<string, unknown>, opp: Record<string, unknown> = {}) => ({ interactive: true, me, opp })
const NU5 = "緑コスト5のU"
const igX02 = new RegExp(`${NOISE.source}|^自分\\.(${NX02}|${NU5})\\.(疲労|コア|Lv|BP)$|^自分\\.${NX02}#\\d\\.(疲労|コア|Lv|BP)$`)
console.log("=== X02-1 動く：自分のアルティメットを召喚したとき手札のこのカードを無償召喚し、そのアルティメット（コスト5）に合体する ===")
scenario({
    name: "sd28-X02-1-combine",
    start: sx({ hand: [UG5, BX02] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { braves: { [NX02]: "combine" }, hosts: [NU5] })
    },
    expect: [`自分.手札: ${nm(UG5, BX02)} → なし`, `自分.${NU5}.場所: なし → アルティメット`, `自分.${NX02}.場所: なし → 合体`],
    ignore: igX02,
})
console.log("=== X02-1 動く：スピリット状態で召喚することも選べる ===")
scenario({
    name: "sd28-X02-1-spirit",
    start: sx({ hand: [UG5, BX02] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { braves: { [NX02]: "spirit" } })
    },
    expect: [`自分.手札: ${nm(UG5, BX02)} → なし`, `自分.${NU5}.場所: なし → アルティメット`, `自分.${NX02}.場所: なし → フィールド`],
    ignore: igX02,
})
console.log("=== X02-1 動く：手札に3枚あれば1枚ずつ確認して3枚とも召喚できる ===")
scenario({
    name: "sd28-X02-1-three",
    start: sx({ hand: [UG5, BX02, BX02, BX02] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { braves: { [NX02]: "spirit" } })
    },
    expect: [
        `自分.手札: ${nm(UG5, BX02, BX02, BX02)} → なし`, `自分.${NU5}.場所: なし → アルティメット`,
        `自分.${NX02}.場所: なし → フィールド`, `自分.${NX02}#2.場所: なし → フィールド`, `自分.${NX02}#3.場所: なし → フィールド`,
    ],
    ignore: igX02,
})
console.log("=== X02-1 動かない：相手のアルティメットが召喚されたときは出ない ===")
scenario({
    name: "sd28-X02-1-opp-ult",
    start: { turn: "opp", interactive: true, me: { hand: [BX02] }, opp: { hand: [UG5] } },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
        drive(t, { braves: { [NX02]: "spirit" } })
    },
    expect: [`相手.手札: ${NU5} → なし`, `相手.${NU5}.場所: なし → アルティメット`],
    ignore: new RegExp(`${NOISE.source}|^相手\\.${NU5}\\.(疲労|コア|Lv|BP)$`),
})
console.log("=== X02-1 動かない：自分のスピリットが召喚されたときは出ない ===")
scenario({
    name: "sd28-X02-1-own-spirit",
    start: sx({ hand: [VAN, BX02] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { braves: { [NX02]: "spirit" } })
    },
    expect: [`自分.手札: ${nm(VAN, BX02)} → ${NX02}`, "自分.ロクケラトプス.場所: なし → フィールド"],
    ignore: ign("ロクケラトプス"),
})
console.log("=== X02-1 動かない：確認を断れば召喚しない ===")
scenario({
    name: "sd28-X02-1-decline",
    start: sx({ hand: [UG5, BX02] }),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        drive(t, { confirm: false })
    },
    expect: [`自分.手札: ${nm(UG5, BX02)} → ${NX02}`, `自分.${NU5}.場所: なし → アルティメット`],
    ignore: igX02,
})

console.log("=== X02-2 動く／動かない：合体条件「コスト5以上のアルティメット」 ===")
combineScenes(BX02, NX02, [{ card: ULT5, name: "コスト5のU", kind: "ultimate" }], [{ card: ULT4, name: "コスト4のU", kind: "ultimate" }, { card: B5, name: "戦闘獣バン・ファロー", kind: "spirit" }])

// X02-3：【合体中】XUトリガーを持たないアルティメットとの合体中、このブレイヴをコスト0にする（合体アルティメットのコストにこのブレイヴの5を足さない。Uトリガーのヒット判定で見る）
const h3 = (host: string, cores: number, brave: boolean, deck: string[], opp: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { ultimates: [{ card: host, cores, label: "合体先", ...(brave ? { brave: { card: BX02, label: "ガイア" } } : {}) }] },
    opp: { deck: top(...deck), ...opp },
})
const atk3 = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id("合体先") })
    pickLabel(t, "a")
    pickLabel(t, "b")
    settle(t, 4)
    t.closeFlash()
    tryAct(t, "opp", { type: "takeLife" })
}
const ign3 = new RegExp(`${NOISE.source}|^自分\\.ガイア\\.|^自分\\.合体先\\.(BP|コア|Lv)$`)
const AB = [{ card: foe(1000), label: "a" }, { card: foe(2000), label: "b" }]
console.log("=== X02-3 動く：XUトリガーを持たない合体先（コスト5）と合体してもコストは5のまま。コスト5の札はヒットしない（5を足して10なら誤ってヒットする） ===")
scenario({
    name: "sd28-X02-3-zero",
    start: h3(U_HIT5, 1, true, [B5], { spirits: AB }),
    steps: atk3,
    // X02 は緑のシンボルを持つので、合体するとシンボル2つで相手のライフが2減る（確定規則）
    expect: [tired("自分", "合体先"), "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`, "相手.ライフ: 5 → 3"],
    ignore: ign3,
})
console.log("=== X02-3 動かない：終焉甲帝が Lv4 になると XU を持つので、ガイアノホコのコスト5が足されて合計12になり、コスト7の札でもヒットして疲労させる ===")
scenario({
    name: "sd28-X02-3-xu-lv4",
    start: h3(U009S, 3, true, [B7], { spirits: AB }),
    steps: atk3,
    expect: [tired("自分", "合体先"), tired("相手", "a"), tired("相手", "b"), "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B7)}`, "相手.ライフ: 5 → 3"], // X02 は緑のシンボルを持つので、合体するとシンボル2つ（ライフが2減る）
    ignore: ign3,
})
console.log("=== X02-3 動かない：合体していない終焉甲帝 Lv4 ではコスト7の札はヒットしない ===")
scenario({
    name: "sd28-X02-3-no-brave",
    start: h3(U009S, 3, false, [B7], { spirits: AB }),
    steps: atk3,
    expect: [tired("自分", "合体先"), "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B7)}`, "相手.ライフ: 5 → 4"],
    ignore: ign3,
})

// X02-4：【合体中】『このアルティメットのアタック/ブロック時』相手のバーストは発動できない
// X02 の合体条件はコスト5以上のアルティメット（確定規則）なので、コスト2の KARA_U ではなくコスト5の殻人のアルティメットを合体先にする
const nb = (brave: boolean, me: Record<string, unknown> = {}, opp: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { ultimates: [{ card: KARA_U5, label: "合体先", ...(brave ? { brave: { card: BX02, label: "ガイア" } } : {}) }], ...me },
    opp: { burst: BURST_D, spirits: [{ card: foe(1000), label: "ブロッカー" }], ...opp },
})
const nbFlow = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id("合体先") })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    t.closeFlash()
    settle(t, 4)
}
const ign4 = new RegExp(`${NOISE.source}|^自分\\.ガイア\\.|^自分\\.合体先\\.(BP|コア|Lv)$`)
const base4 = [tired("自分", "合体先"), gone("相手", "ブロッカー")]
const trashB = `相手.トラッシュ: なし → ${foeName(1000)}`
const fires = ["相手.バースト: 破壊後ドロー → なし", `相手.トラッシュ: なし → ${nm(BURST_D, foe(1000))}`, "相手.手札: なし → ロクケラトプス", "相手.デッキ枚数: 40 → 39"]
console.log("=== X02-4 動く：合体アルティメットがアタックし、ブロッカーが破壊されても、そのバトルの間は相手のバーストが発動できない ===")
scenario({ name: "sd28-X02-4-attack", start: nb(true), steps: nbFlow, expect: [...base4, trashB], ignore: ign4 })
console.log("=== X02-4 動く：ブロックしたときも同様（相手のアタッカーが破壊されても相手のバーストが発動できない） ===")
scenario({
    name: "sd28-X02-4-block",
    start: { turn: "opp", phase: "attack", interactive: true, me: { ultimates: [{ card: KARA_U5, label: "合体先", brave: { card: BX02, label: "ガイア" } }] }, opp: { burst: BURST_D, spirits: [{ card: foe(1000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("合体先") })
        t.closeFlash()
        settle(t, 4)
    },
    expect: [tired("自分", "合体先"), gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(1000)}`],
    ignore: ign4,
})
console.log("=== X02-4 動かない：合体していなければ相手のバーストが発動できる ===")
scenario({ name: "sd28-X02-4-no-brave", start: nb(false), steps: nbFlow, expect: [...base4, ...fires], ignore: ign4 })
void [BURST_D, R3, UG4, ULT3, foeUlt, yes, skip, cardOfCost, B3, assert, uScene, combineScenes, N009, KARA_U, drive]

console.log("すべてのチェックに合格しました 🎉（part1132）")
