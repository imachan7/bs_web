// smoke パート1120（SD26 赤 001〜004：処理順の表 SD26_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert } from "./helpers"
import {
    BRAVE0, BRAVE3, C001, C002, C003, C004, C007, C009, ENHANCE, N001, N002, N003, N004, NBRAVE0, NOISE, RYU, SJ13, SWORD_SP, VAN,
    ans, bpNow, cardPick, foe, foeName, foeUlt, gone, newUnit, nm, pick, scenario, tired, top, verifyParts, verifySD26,
} from "./sd26red"
import type { ScenarioCtx } from "./sd26red"

console.log("=== 前提: カードの機械確認 ===")
verifySD26()
verifyParts()

const atk = (t: ScenarioCtx, name: string): void => t.act("me", { type: "attack", instanceId: t.id(name) })

// ---- 001 スラスト・シェパード（Lv1＝1コア BP1000／Lv2＝2コア BP2000） ----
const sp001 = (cores: number, opp: Record<string, unknown> = {}) => ({ phase: "attack" as const, me: { spirits: [{ card: C001, cores }] }, opp })
console.log("=== 001-1 動く：Lv2 のアタック宣言で、そのバトルの間 BP+3000 ===")
scenario({
    name: "sd26-001-lv2",
    start: sp001(2),
    steps: (t) => atk(t, N001),
    expect: [tired("自分", N001), `自分.${N001}.BP: 2000 → 5000`],
    ignore: NOISE,
})
console.log("=== 001-1 動く：ブロックされなかったアタックでも上がる（アタック時なので）。バトルが終われば戻る ===")
scenario({
    name: "sd26-001-unblocked",
    start: sp001(2),
    steps(t) {
        atk(t, N001)
        t.closeFlash()
        assert(bpNow(t, `自分.${N001}`) === 5000, "ブロック宣言の時点で BP5000")
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N001), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 001-1 動かない：Lv1 のアタックでは上がらない ===")
scenario({
    name: "sd26-001-lv1",
    start: sp001(1),
    steps: (t) => atk(t, N001),
    expect: [tired("自分", N001)],
    ignore: NOISE,
})

// ---- 002 リューマン・チャージャー（Lv1＝1コア BP2000／Lv2＝2コア 3000／Lv3＝4コア 5000） ----
const sp002 = (cores: number, me: Record<string, unknown> = {}, opp: Record<string, unknown> = {}) => ({ phase: "attack" as const, me: { spirits: [{ card: C002, cores }], ...me }, opp })
console.log("=== 002-1 動く：Lv1 のアタックで1枚引く ===")
scenario({
    name: "sd26-002-1-lv1",
    start: sp002(1),
    steps: (t) => atk(t, N002),
    expect: [tired("自分", N002), `自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 002-1 動く：Lv3 のアタックでも1枚引く ===")
scenario({
    name: "sd26-002-1-lv3",
    start: sp002(4),
    steps: (t) => atk(t, N002),
    expect: [tired("自分", N002), `自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 002-1 動かない：デッキ0枚なら引けないが負けない ===")
scenario({
    name: "sd26-002-1-empty",
    start: sp002(1, { deck: [] }),
    steps(t) {
        atk(t, N002)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N002), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

console.log("=== 002-2 動く：Lv2 で召喚すると、自分自身・「リューマン」の自分のスピリット・アルティメットが BP+1000。ほかの名前・相手の「リューマン」は上がらない ===")
scenario({
    name: "sd26-002-2-lv2",
    start: {
        me: { hand: [C002], spirits: [{ card: RYU, label: "友" }, { card: VAN, label: "他" }], ultimates: [{ card: C007, label: "U007" }] },
        opp: { spirits: [{ card: RYU, label: "敵リューマン" }] },
    },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, level: 2 })
    },
    expect: [`自分.手札: ${nm(C002)} → なし`, `自分.${N002}.場所: なし → フィールド`, `自分.${N002}.BP: なし → 4000`, "自分.友.BP: 2000 → 3000", "自分.U007.BP: 5000 → 6000"],
    ignore: newUnit(N002),
})
console.log("=== 002-2 動かない：Lv1 で召喚したときは上がらない ===")
scenario({
    name: "sd26-002-2-lv1",
    start: { me: { hand: [C002], spirits: [{ card: RYU, label: "友" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${nm(C002)} → なし`, `自分.${N002}.場所: なし → フィールド`, `自分.${N002}.BP: なし → 2000`],
    ignore: newUnit(N002),
})
console.log("=== 002-2 動く：解決後に場に出た「リューマン」にも効く ===")
scenario({
    name: "sd26-002-2-later",
    start: { me: { hand: [RYU], spirits: [{ card: C002, cores: 2, label: "充電" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: ["自分.手札: ルーキー・リューマン → なし", "自分.ルーキー・リューマン.場所: なし → フィールド", "自分.ルーキー・リューマン.BP: なし → 3000"],
    ignore: newUnit("ルーキー・リューマン"),
})
console.log("=== 002-2 動かない：名前に「リューマン」が無いスピリットは後から出ても上がらない ===")
scenario({
    name: "sd26-002-2-later-other",
    start: { me: { hand: [VAN], spirits: [{ card: C002, cores: 2, label: "充電" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: ["自分.手札: ロクケラトプス → なし", "自分.ロクケラトプス.場所: なし → フィールド", "自分.ロクケラトプス.BP: なし → 1000"],
    ignore: newUnit("ロクケラトプス"),
})

// ---- 003 リューマン・ウィソード（Lv1＝1コア BP3000／Lv2＝3コア 6000） ----
const sum003 = (deck: string[], handAfter: string[], deckAfter: number, trashAfter: string[], interactive = false) => ({
    start: { interactive, me: { hand: [C003], deck } },
    expect: [
        `自分.手札: ${nm(C003)} → ${nm(...handAfter)}`,
        `自分.デッキ枚数: ${deck.length} → ${deckAfter}`,
        `自分.トラッシュ: なし → ${nm(...trashAfter)}`,
        `自分.${N003}.場所: なし → フィールド`,
        `自分.${N003}.BP: なし → 3000`,
    ],
})
const run003 = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0 })
console.log("=== 003-1 動く：召喚時に4枚をオープンし、剣刃のブレイヴ1枚を手札に加え、残り3枚を破棄する ===")
{
    const s = sum003(top(C009, VAN, VAN, VAN), [C009], 36, [VAN, VAN, VAN])
    scenario({ name: "sd26-003-1-hit", start: s.start, steps: run003, expect: s.expect, ignore: newUnit(N003) })
}
console.log("=== 003-1 動く：剣刃のブレイヴが2枚あれば自分が選ぶ（2枚目を選ぶ） ===")
{
    const s = sum003(top(SJ13, C009, VAN, VAN), [C009], 36, [SJ13, VAN, VAN], true)
    scenario({
        name: "sd26-003-1-choose",
        start: s.start,
        steps(t) {
            run003(t)
            ans(t, cardPick(1))
        },
        expect: s.expect,
        ignore: newUnit(N003),
    })
}
console.log("=== 003-1 動かない：剣刃のスピリットや別系統のブレイヴしか無ければ4枚とも破棄（手札は増えない） ===")
{
    const s = sum003(top(SWORD_SP, BRAVE3, VAN, VAN), [], 36, [SWORD_SP, BRAVE3, VAN, VAN])
    scenario({ name: "sd26-003-1-none", start: s.start, steps: run003, expect: s.expect, ignore: newUnit(N003) })
}
console.log("=== 003-1 動く：デッキが4枚未満なら引ける分だけ（2枚しか無い） ===")
{
    const s = sum003([C009, VAN], [C009], 0, [VAN])
    scenario({ name: "sd26-003-1-short", start: s.start, steps: run003, expect: s.expect, ignore: newUnit(N003) })
}

const host003 = (cores: number, brave = false) => ({ me: { spirits: [{ card: C003, cores, label: "host", ...(brave ? { brave: { card: BRAVE0 } } : {}) }, ...(brave ? [] : [{ card: BRAVE0 }])] } })
const noBrave = new RegExp(`リザーブ|トラッシュのコア|^自分\\.${NBRAVE0}\\.|^自分\\.host\\.コア$`)
console.log("=== 003-2 動く：Lv2 で合体した間は BP+5000 ===")
scenario({
    name: "sd26-003-2-lv2",
    start: host003(3),
    steps: (t) => t.act("me", { type: "combineBrave", braveInstanceId: t.id(NBRAVE0), hostInstanceId: t.id("host") }),
    expect: ["自分.host.BP: 6000 → 11000"],
    ignore: noBrave,
})
console.log("=== 003-2 動かない：Lv1 で合体しても上がらない ===")
scenario({
    name: "sd26-003-2-lv1",
    start: host003(1),
    steps: (t) => t.act("me", { type: "combineBrave", braveInstanceId: t.id(NBRAVE0), hostInstanceId: t.id("host") }),
    expect: [],
    ignore: noBrave,
})
console.log("=== 003-2 動かない：分離したら BP+5000 は消える ===")
scenario({
    name: "sd26-003-2-detach",
    start: host003(3, true),
    steps: (t) => t.act("me", { type: "detachBrave", braveInstanceId: t.id(NBRAVE0) }),
    expect: ["自分.host.BP: 11000 → 6000"],
    ignore: noBrave,
})

// ---- 004 リューマン・リベリオン（Lv1＝1コア BP3000／Lv2＝2コア 4000／Lv3＝3コア 6000） ----
const sp004 = (cores: number, opp: Record<string, unknown>, me: Record<string, unknown> = {}, interactive = false) => ({ phase: "attack" as const, interactive, me: { spirits: [{ card: C004, cores }], ...me }, opp })
console.log("=== 004-1 動く：Lv2（BP4000）で BP4000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd26-004-1-lv2",
    start: sp004(2, { spirits: [{ card: foe(4000), label: "敵" }] }),
    steps: (t) => atk(t, N004),
    expect: [tired("自分", N004), gone("相手", "敵"), `相手.トラッシュ: なし → ${foeName(4000)}`],
    ignore: NOISE,
})
console.log("=== 004-1 動く：Lv1（BP3000）では BP3000 のほうだけ破壊し、BP4000 は破壊しない ===")
scenario({
    name: "sd26-004-1-lv1",
    start: sp004(1, { spirits: [{ card: foe(3000), label: "低" }, { card: foe(4000), label: "高" }] }),
    steps: (t) => atk(t, N004),
    expect: [tired("自分", N004), gone("相手", "低"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: NOISE,
})
console.log("=== 004-1 動く：Lv3（BP6000）で BP6000 を破壊する ===")
scenario({
    name: "sd26-004-1-lv3",
    start: sp004(3, { spirits: [{ card: foe(6000), label: "敵" }] }),
    steps: (t) => atk(t, N004),
    expect: [tired("自分", N004), gone("相手", "敵"), `相手.トラッシュ: なし → ${foeName(6000)}`],
    ignore: NOISE,
})
console.log("=== 004-1 動く：2体とも破壊できるなら自分が選ぶ ===")
scenario({
    name: "sd26-004-1-choose",
    start: sp004(2, { spirits: [{ card: foe(3000), label: "A" }, { card: foe(4000), label: "B" }] }, {}, true),
    steps(t) {
        atk(t, N004)
        ans(t, pick(t, "A"))
    },
    expect: [tired("自分", N004), gone("相手", "A"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: NOISE,
})
console.log("=== 004-1 動かない：BP5000 しかいなければ（Lv2 BP4000）不発 ===")
scenario({
    name: "sd26-004-1-high",
    start: sp004(2, { spirits: [{ card: foe(5000), label: "敵" }] }),
    steps: (t) => atk(t, N004),
    expect: [tired("自分", N004)],
    ignore: NOISE,
})
console.log("=== 004-1 動かない：相手のアルティメットしかいなければ不発（BP が低くても「スピリット」に当たらない） ===")
scenario({
    name: "sd26-004-1-ult",
    start: sp004(2, { ultimates: [{ card: foeUlt(1000), label: "相手のU" }] }),
    steps: (t) => atk(t, N004),
    expect: [tired("自分", N004)],
    ignore: NOISE,
})
console.log("=== 004-1 動かない：【強化】があっても上限は上がらない（「このスピリットのBP以下」） ===")
scenario({
    name: "sd26-004-1-kyoka",
    start: sp004(2, { spirits: [{ card: foe(5000), label: "敵" }] }, { spirits: [{ card: C004, cores: 2 }, { card: ENHANCE, label: "強化役" }] }),
    steps: (t) => atk(t, N004),
    expect: [tired("自分", N004)],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1120）")
