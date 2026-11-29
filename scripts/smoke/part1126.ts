// smoke パート1126（SD27 赤 004・005・006：処理順の表 SD27_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import {
    B006, B3, B4, BRAVE3, C004, FLAME, MYOL, N004, N005, N006, NX01, OPP_U, RATA, RW, SHIELD, U005, U009, U010, U6, ULT_BRAVE, UX01, VAN,
    ans, costConditionScenes, destroyer, drive, foe, foeUlt, foeUltName, light, lightBrave, nm, pick, pickCards, plain, plainBrave, scenario, uScene, verify, verifyParts, verifySD27,
} from "./sd27red"
import type { ScenarioCtx } from "./sd27red"

console.log("=== 前提: カードの機械確認 ===")
verifySD27()
verifyParts()
verify(U6, "合体先のU", "ultimate", 6)

const NZ = /リザーブ|トラッシュのコア/
// 召喚した個体の付随（疲労・コア・Lv・BP）は本題でないので外す
const sm = (name: string, extra = ""): RegExp => new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$${extra ? "|" + extra : ""}`)
const summon0 = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0 })

// ---- 004-1 手札にあるこのスピリットカードのコストを、自分のライフと同じ数にする（Lv1＝1コアなので、リザーブはライフ＋1） ----
const holoLines = (hand: string[]): string[] => [`自分.手札: ${nm(...hand)} → なし`, `自分.${N004}.場所: なし → フィールド`]
console.log("=== 004-1 動く：ライフ3のときコスト3で召喚できる（リザーブ4） ===")
scenario({
    name: "sd27-004-1-life3",
    start: { me: { life: 3, hand: [C004], reserve: 4 } },
    steps: summon0,
    expect: holoLines([C004]),
    ignore: sm(N004),
})
console.log("=== 004-1 動く：ライフ2ならコスト2に下がる（リザーブ3） ===")
scenario({
    name: "sd27-004-1-life2",
    start: { me: { life: 2, hand: [C004], reserve: 3 } },
    steps: summon0,
    expect: holoLines([C004]),
    ignore: sm(N004),
})
console.log("=== 004-1 動かない：ライフ4ならコスト4（リザーブ4では召喚できない） ===")
scenario({
    name: "sd27-004-1-life4",
    start: { me: { life: 4, hand: [C004], reserve: 4 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 004-1 動かない：相手のライフが少なくても数えるのは自分のライフ（自分4・相手1：コスト4） ===")
scenario({
    name: "sd27-004-1-opp-life",
    start: { me: { life: 4, hand: [C004], reserve: 4 }, opp: { life: 1 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})

// ---- 004-2 『このスピリットの召喚時』手札の光導ブレイヴを、コストを支払わずに好きなだけ召喚できる ----
const LBa = lightBrave("光導ブレイヴA")
const LBb = lightBrave("光導ブレイヴB")
const LBd = lightBrave("光導ドロー", true)
const PB = plainBrave("非光導ブレイヴ")
const LS = light(6, "光導スピリットC")
const NBa = getCard(LBa).name
const NBb = getCard(LBb).name
const NBd = getCard(LBd).name
const holo = (hand: string[]) => ({ interactive: true, me: { hand } })
const braveIgnore = new RegExp(`${sm(N004).source}|^自分\\.(${NBa}|${NBb}|${NBd})\\.(疲労|コア|Lv|BP)$`)
console.log("=== 004-2 動く：光導ブレイヴ2枚を、1枚はスピリット状態・1枚はこのスピリットに合体で召喚する ===")
scenario({
    name: "sd27-004-2-two",
    start: holo([C004, LBa, LBb]),
    steps(t) {
        summon0(t)
        drive(t, { cards: [NBa, NBb], braves: { [NBa]: "spirit", [NBb]: "combine" }, hosts: [N004] })
    },
    expect: [`自分.手札: ${nm(C004, LBa, LBb)} → なし`, `自分.${N004}.場所: なし → フィールド`, `自分.${NBa}.場所: なし → フィールド`, `自分.${NBb}.場所: なし → 合体`],
    ignore: braveIgnore,
})
console.log("=== 004-2 動く：召喚したブレイヴの『このブレイヴの召喚時』は発揮する（ドロー1） ===")
scenario({
    name: "sd27-004-2-onsummon",
    start: holo([C004, LBd]),
    steps(t) {
        summon0(t)
        drive(t, { cards: [NBd], braves: { [NBd]: "spirit" }, hosts: [N004] })
    },
    expect: [`自分.手札: ${nm(C004, LBd)} → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39", `自分.${N004}.場所: なし → フィールド`, `自分.${NBd}.場所: なし → フィールド`],
    ignore: braveIgnore,
})
console.log("=== 004-2 動かない：手札に光導ブレイヴが無ければ（光導でないブレイヴ・光導のスピリットだけ）何も起きない ===")
scenario({
    name: "sd27-004-2-none",
    start: holo([C004, PB, LS]),
    steps(t) {
        summon0(t)
        drive(t, { confirm: false })
    },
    expect: [`自分.手札: ${nm(C004, PB, LS)} → ${nm(PB, LS)}`, `自分.${N004}.場所: なし → フィールド`],
    ignore: braveIgnore,
})
console.log("=== 004-2 動かない：確認を断れば召喚しない ===")
scenario({
    name: "sd27-004-2-decline",
    start: holo([C004, LBa]),
    steps(t) {
        summon0(t)
        drive(t, { confirm: false })
    },
    expect: [`自分.手札: ${nm(C004, LBa)} → ${nm(LBa)}`, `自分.${N004}.場所: なし → フィールド`],
    ignore: braveIgnore,
})
console.log("=== 004-2 動かない：確認に答えても0枚で終えれば召喚しない（好きなだけ＝0枚でもよい） ===")
scenario({
    name: "sd27-004-2-zero",
    start: holo([C004, LBa]),
    steps(t) {
        summon0(t)
        drive(t, { cards: [] })
    },
    expect: [`自分.手札: ${nm(C004, LBa)} → ${nm(LBa)}`, `自分.${N004}.場所: なし → フィールド`],
    ignore: braveIgnore,
})

// ---- 004-3 このスピリットのシンボルは紫/緑/白/黄/青としても扱う（シンボルの数は1つのまま） ----
console.log("=== 004-3 動く：白シンボルの軽減がほしいカード（ミョルニール：コスト2・軽減白白・Lv1は2コア）に、ホロロの1シンボルを白として使える（リザーブ3） ===")
scenario({
    name: "sd27-004-3-white",
    start: { me: { spirits: [{ card: C004 }], hand: [MYOL], reserve: 3 } },
    steps: summon0,
    expect: [`自分.手札: ${nm(MYOL)} → なし`, `自分.${getCard(MYOL).name}.場所: なし → フィールド`],
    ignore: sm(getCard(MYOL).name),
})
console.log("=== 004-3 動く：赤白の軽減（コスト3）には、1つのシンボルは赤か白のどちらか1色だけで1つ軽減（リザーブ3） ===")
scenario({
    name: "sd27-004-3-red-or-white",
    start: { me: { spirits: [{ card: C004 }], hand: [RW], reserve: 3 } },
    steps: summon0,
    expect: [`自分.手札: ${nm(RW)} → なし`, `自分.${getCard(RW).name}.場所: なし → フィールド`],
    ignore: sm(getCard(RW).name),
})
console.log("=== 004-3 動かない：1つのシンボルで赤と白を同時には軽減できない（リザーブ2では召喚できない） ===")
scenario({
    name: "sd27-004-3-not-both",
    start: { me: { spirits: [{ card: C004 }], hand: [RW], reserve: 2 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== 004-3 動かない：場にいない（手札の）ホロロには効かない ===")
scenario({
    name: "sd27-004-3-in-hand",
    start: { me: { hand: [MYOL, C004], reserve: 3 } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})

// ---- 005-1 【召喚条件：コスト1以上の自分のスピリット1体以上】 ----
console.log("=== 005-1 召喚条件 ===")
costConditionScenes(U005, N005, 3, 1)

// ---- 005-2 Lv3･Lv4･Lv5『自分のターン』光導の自分のスピリットの効果で相手のスピリットを対象にするとき、相手のアルティメットも対象にできる ----
const LD = destroyer("光導破壊役", "光導", "onSummon")
const PD = destroyer("非光導破壊役", "星竜", "onSummon")
const LDB = destroyer("光導ブロック役", "光導", "onBlock")
const nmLD = getCard(LD).name
const eu = foeUlt(5000)
const euName = foeUltName(5000)
const foe3 = foe(3000)
const foe3Name = getCard(foe3).name
// 破壊の対象を選ぶ待ちの候補に、相手のアルティメットが入っているか
const ultInCandidates = (t: ScenarioCtx, label: string): boolean => {
    const pc = t.state.pendingChoice
    assert(pc !== null && pc.kind === "target", "対象を選ぶ待ちが出る")
    return (pc?.candidates ?? []).includes(t.id(label))
}
const oppField = { ultimates: [{ card: eu, label: "敵U" }], spirits: [{ card: foe3, label: "敵スピリットA" }, { card: foe3, label: "敵スピリットB" }] }
console.log("=== 005-2 動く：自分のターンに光導スピリットの召喚時の破壊で、相手のアルティメット（BP5000）を選んで破壊できる ===")
scenario({
    name: "sd27-005-2-ok",
    start: { interactive: true, me: { ultimates: [{ card: U005, cores: 1 }], hand: [LD] }, opp: oppField },
    steps(t) {
        summon0(t)
        assert(ultInCandidates(t, "敵U"), "相手のアルティメットが候補に入る")
        ans(t, pick(t, "敵U"))
    },
    expect: [`自分.手札: ${nm(LD)} → なし`, `自分.${nmLD}.場所: なし → フィールド`, "相手.敵U.場所: アルティメット → なし", `相手.トラッシュ: なし → ${nm(eu)}`],
    ignore: sm(nmLD),
})
console.log("=== 005-2 動かない：光導でないスピリットの効果では相手のアルティメットは候補に入らない ===")
scenario({
    name: "sd27-005-2-not-light",
    start: { interactive: true, me: { ultimates: [{ card: U005, cores: 1 }], hand: [PD] }, opp: oppField },
    steps(t) {
        summon0(t)
        assert(!ultInCandidates(t, "敵U"), "光導でないスピリットの効果ではアルティメットは候補に入らない")
        ans(t, pick(t, "敵スピリットA"))
    },
    expect: [`自分.手札: ${nm(PD)} → なし`, `自分.${getCard(PD).name}.場所: なし → フィールド`, "相手.敵スピリットA.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe3)}`],
    ignore: sm(getCard(PD).name),
})
console.log("=== 005-2 動かない：バイアーが場にいなければ候補に入らない ===")
scenario({
    name: "sd27-005-2-absent",
    start: { interactive: true, me: { hand: [LD] }, opp: oppField },
    steps(t) {
        summon0(t)
        assert(!ultInCandidates(t, "敵U"), "バイアーがいなければアルティメットは候補に入らない")
        ans(t, pick(t, "敵スピリットA"))
    },
    expect: [`自分.手札: ${nm(LD)} → なし`, `自分.${nmLD}.場所: なし → フィールド`, "相手.敵スピリットA.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe3)}`],
    ignore: sm(nmLD),
})
console.log("=== 005-2 動かない：相手のターンには候補に入らない（相手の攻撃を光導スピリットがブロックしたときのブロック時の破壊） ===")
scenario({
    name: "sd27-005-2-opp-turn",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { ultimates: [{ card: U005, cores: 1 }], spirits: [{ card: LDB }] },
        opp: { ultimates: [{ card: eu, label: "敵U" }], spirits: [{ card: foe(1000), label: "攻撃" }, { card: foe3, label: "別のスピリット" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(getCard(LDB).name) })
        assert(!ultInCandidates(t, "敵U"), "相手のターンには相手のアルティメットは候補に入らない")
        ans(t, pick(t, "別のスピリット"))
    },
    expect: ["相手.攻撃.疲労: false → true", `自分.${getCard(LDB).name}.疲労: false → true`, "相手.別のスピリット.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe3)}`],
    ignore: NZ,
})

// ---- 005-3 【Uトリガー】Lv4･Lv5 ヒットしたとき、自分のトラッシュのスピリットカード1枚を手札に戻す ----
const nmB3 = getCard(B3).name
const nmB4 = getCard(B4).name
const u005 = { ult: U005, name: N005, cores: 2, hitCost: 2 }
console.log("=== 005-3 動く：コスト2の札でヒットし、トラッシュのスピリット1枚を手札に戻す ===")
uScene({ ...u005, label: "hit", hit: true, me: { trash: [B3] }, extra: [`自分.手札: なし → ${nmB3}`, `自分.トラッシュ: ${nmB3} → なし`] })
console.log("=== 005-3 動く：トラッシュのスピリットが2枚あれば自分が選ぶ ===")
uScene({
    ...u005,
    label: "choose",
    hit: true,
    me: { trash: [B3, B4] },
    steps: (t) => pickCards(t, nmB4),
    extra: [`自分.手札: なし → ${nmB4}`, `自分.トラッシュ: ${nm(B3, B4)} → ${nmB3}`],
})
console.log("=== 005-3 動く：トラッシュのマジックは戻せない（スピリットだけを戻す） ===")
uScene({ ...u005, label: "magic-in-trash", hit: true, me: { trash: [FLAME, B3] }, extra: [`自分.手札: なし → ${nmB3}`, `自分.トラッシュ: ${nm(FLAME, B3)} → ${getCard(FLAME).name}`] })
console.log("=== 005-3 動かない：コスト3の札ではヒットせず、戻さない ===")
uScene({ ...u005, label: "miss", hit: false, me: { trash: [B3] }, extra: [] })
console.log("=== 005-3 動かない：トラッシュにスピリットカードが無ければ戻せない（ヒットは成立） ===")
uScene({ ...u005, label: "no-spirit", hit: true, me: { trash: [FLAME] }, extra: [] })
console.log("=== 005-3 動かない：Lv3 では Uトリガーを行わない ===")
uScene({ ...u005, cores: 1, label: "lv3", hit: true, noTrigger: true, me: { trash: [B3] }, extra: [] })

// ---- 006-1 Lv1『このブレイヴの召喚時』相手の合体スピリットのブレイヴ1つを破壊する ----
const HOST = light(2, "光導ホスト")
const nmHost = getCard(HOST).name
const nmBrave3 = getCard(ULT_BRAVE).name
const combine = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id(nmHost) })
const swordIgnore = new RegExp(`${sm(N006).source}|^自分\\.${nmHost}\\.(コア|Lv|BP)$`)
const oppHosted = (suffix = "") => ({ card: VAN, label: `敵ホスト${suffix}`, brave: { card: ULT_BRAVE, label: `敵ブレイヴ${suffix}` } })
console.log("=== 006-1 動く：合体して召喚し、相手の合体スピリットのブレイヴ1つを破壊する（ホストは場に残る） ===")
scenario({
    name: "sd27-006-1-combine",
    start: { me: { spirits: [{ card: HOST }], hand: [B006] }, opp: { spirits: [oppHosted()] } },
    steps: combine,
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`, "相手.敵ブレイヴ.場所: 合体 → なし", `相手.トラッシュ: なし → ${nmBrave3}`, "相手.敵ホスト.BP: 3000 → 1000"],
    ignore: swordIgnore,
})
console.log("=== 006-1 動く：スピリット状態で召喚しても発揮する（Q23198） ===")
scenario({
    name: "sd27-006-1-spirit-state",
    start: { me: { hand: [B006] }, opp: { spirits: [oppHosted()] } },
    steps: summon0,
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → フィールド`, "相手.敵ブレイヴ.場所: 合体 → なし", `相手.トラッシュ: なし → ${nmBrave3}`, "相手.敵ホスト.BP: 3000 → 1000"],
    ignore: swordIgnore,
})
console.log("=== 006-1 動く：相手の合体スピリットが2体いれば、自分が選んだほうのブレイヴだけを破壊する ===")
scenario({
    name: "sd27-006-1-choose",
    start: { interactive: true, me: { spirits: [{ card: HOST }], hand: [B006] }, opp: { spirits: [oppHosted("A"), oppHosted("B")] } },
    steps(t) {
        combine(t)
        drive(t, { hosts: ["敵ホストB", "敵ブレイヴB"] })
    },
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`, "相手.敵ブレイヴB.場所: 合体 → なし", `相手.トラッシュ: なし → ${nmBrave3}`, "相手.敵ホストB.BP: 3000 → 1000"],
    ignore: swordIgnore,
})
console.log("=== 006-1 動かない：相手の合体アルティメットのブレイヴには当たらない（バイアーが場にいても同じ） ===")
scenario({
    name: "sd27-006-1-ult-brave",
    start: {
        me: { ultimates: [{ card: U005, cores: 1 }], spirits: [{ card: HOST }], hand: [B006] },
        opp: { ultimates: [{ card: U6, label: "敵U", brave: { card: ULT_BRAVE, label: "敵Uのブレイヴ" } }] },
    },
    steps: combine,
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`],
    ignore: swordIgnore,
})
console.log("=== 006-1 動かない：相手に合体したスピリットがいなければ不発 ===")
scenario({
    name: "sd27-006-1-none",
    start: { me: { spirits: [{ card: HOST }], hand: [B006] }, opp: { spirits: [{ card: VAN, label: "敵ホスト" }] } },
    steps: combine,
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`],
    ignore: swordIgnore,
})
// 発生源はブレイヴなので【装甲】では防げず、【重装甲】だけが防ぐ（BRAVE.md §12.1。表の「【装甲】が効く」は書き誤り）
console.log("=== 006-1 動く：ホストの【装甲：赤】（ラタトスカ）ではブレイヴの効果を防げない ===")
scenario({
    name: "sd27-006-1-armor",
    start: { me: { spirits: [{ card: HOST }], hand: [B006] }, opp: { spirits: [{ card: RATA, label: "装甲ホスト", brave: { card: ULT_BRAVE, label: "敵ブレイヴ" } }] } },
    steps: combine,
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`, "相手.敵ブレイヴ.場所: 合体 → なし", `相手.トラッシュ: なし → ${nmBrave3}`, "相手.装甲ホスト.BP: 3000 → 1000"],
    ignore: swordIgnore,
})
console.log("=== 006-1 動かない：ホストが【重装甲：赤】（SD20-005 トルーパーモービル）なら破壊されない ===")
scenario({
    name: "sd27-006-1-heavy-armor",
    start: { me: { spirits: [{ card: HOST }], hand: [B006] }, opp: { spirits: [{ card: "SD20-005", cores: 1, label: "重装甲ホスト", brave: { card: ULT_BRAVE, label: "敵ブレイヴ" } }] } },
    steps: combine,
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`],
    ignore: swordIgnore,
})

// ---- 006-2・006-3 合体条件：光導／コスト6以上のアルティメット ----
const ignoreCombine = new RegExp(`${sm(N006).source}|^自分\\.(${getCard(UX01).name}|${getCard(U010).name})\\.(コア|Lv|BP)$`)
const combineTo = (label: string) => (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id(label) })
const rejectTo = (label: string) => (t: ScenarioCtx): void => t.actRejected("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id(label) })
console.log("=== 006-2 動く：系統が光導のスピリットに合体できる（006-1 の場面）。006-3 動く：コスト6・7のアルティメットに合体できる ===")
scenario({
    name: "sd27-006-3-cost7",
    start: { me: { ultimates: [{ card: UX01, cores: 1 }], hand: [B006] } },
    steps: combineTo(NX01),
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`],
    ignore: ignoreCombine,
})
scenario({
    name: "sd27-006-3-cost6",
    start: { me: { ultimates: [{ card: U010, cores: 1 }], hand: [B006] } },
    steps: combineTo(getCard(U010).name),
    expect: [`自分.手札: ${nm(B006)} → なし`, `自分.${N006}.場所: なし → 合体`],
    ignore: ignoreCombine,
})
console.log("=== 006-3 動かない：コスト5以下のアルティメット（ドラグノ究極兵コスト5・バイアーコスト3）には合体できない ===")
scenario({
    name: "sd27-006-3-cost5",
    start: { me: { ultimates: [{ card: U009, cores: 1 }], hand: [B006] } },
    steps: rejectTo(getCard(U009).name),
    expect: [],
})
scenario({
    name: "sd27-006-3-cost3",
    start: { me: { ultimates: [{ card: U005, cores: 1 }], hand: [B006] } },
    steps: rejectTo(N005),
    expect: [],
})
console.log("=== 006-2 動かない：系統が光導でないスピリットには合体できない ===")
scenario({
    name: "sd27-006-2-not-light",
    start: { me: { spirits: [{ card: VAN, label: "ロクケラトプス" }], hand: [B006] } },
    steps: rejectTo("ロクケラトプス"),
    expect: [],
})

// ---- 006-4 【合体中】『このスピリット/アルティメットのアタック時』相手のバースト1つを破棄することで、ボイドからコア2個を合体先に置く ----
const bursted = (host: Record<string, unknown>) => ({ phase: "attack" as const, interactive: true, me: host, opp: { burst: SHIELD } })
const spiritHost = { spirits: [{ card: HOST, brave: { card: B006 } }] }
const atkHost = (t: ScenarioCtx, label: string): void => t.act("me", { type: "attack", instanceId: t.id(label) })
const hostIgnore = new RegExp(`${NZ.source}|^自分\\.(${nmHost}|${N006}|合体先のU)\\.(Lv|BP)$`)
const burstGone = [`相手.バースト: ${getCard(SHIELD).name} → なし`, `相手.トラッシュ: なし → ${nm(SHIELD)}`]
console.log("=== 006-4 動く：合体スピリットがアタックし、相手のバーストを破棄してボイドからコア2個がホストに置かれる ===")
scenario({
    name: "sd27-006-4-spirit",
    start: bursted(spiritHost),
    steps(t) {
        atkHost(t, nmHost)
        drive(t)
    },
    expect: [`自分.${nmHost}.疲労: false → true`, `自分.${nmHost}.コア: 1 → 3`, ...burstGone],
    ignore: hostIgnore,
})
console.log("=== 006-4 動く：合体アルティメットがアタックしても同じ（コア2個がアルティメットに置かれる） ===")
scenario({
    name: "sd27-006-4-ultimate",
    start: bursted({ ultimates: [{ card: U6, cores: 1, brave: { card: B006 } }] }),
    steps(t) {
        atkHost(t, "合体先のU")
        drive(t)
    },
    expect: ["自分.合体先のU.疲労: false → true", "自分.合体先のU.コア: 1 → 3", ...burstGone],
    ignore: hostIgnore,
})
console.log("=== 006-4 動かない：相手にバーストが無ければ払えず不発 ===")
scenario({
    name: "sd27-006-4-no-burst",
    start: { phase: "attack", interactive: true, me: spiritHost },
    steps(t) {
        atkHost(t, nmHost)
        drive(t, { confirm: false })
    },
    expect: [`自分.${nmHost}.疲労: false → true`],
    ignore: hostIgnore,
})
console.log("=== 006-4 動かない：確認を断れば何も起きない ===")
scenario({
    name: "sd27-006-4-decline",
    start: bursted(spiritHost),
    steps(t) {
        atkHost(t, nmHost)
        drive(t, { confirm: false })
    },
    expect: [`自分.${nmHost}.疲労: false → true`],
    ignore: hostIgnore,
})
console.log("=== 006-4 動かない：合体していない（スピリット状態の）ブレイヴ自身がアタックしても発揮しない ===")
scenario({
    name: "sd27-006-4-spirit-state",
    start: bursted({ spirits: [{ card: B006 }] }),
    steps(t) {
        atkHost(t, N006)
        drive(t, { confirm: false })
    },
    expect: [`自分.${N006}.疲労: false → true`],
    ignore: hostIgnore,
})
console.log("=== 006-4 動かない：ブロックしたとき（アタックでない）は発揮しない ===")
scenario({
    name: "sd27-006-4-block",
    start: { turn: "opp", phase: "attack", interactive: true, me: spiritHost, opp: { burst: SHIELD, spirits: [{ card: foe(100), label: "攻撃" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(nmHost) })
        t.closeFlash()
    },
    expect: [`自分.${nmHost}.疲労: false → true`, "相手.攻撃.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe(100))}`],
    ignore: hostIgnore,
})

// ---- 005-2 の広がり（Q19723）：範囲の効果・義務にも相手のアルティメットが入る ----
const areaId = "TEST-AREA-DESTROYER"
CARD_DB.set(areaId, { ...getCard(LD), cardId: areaId, name: "光導範囲破壊役", effects: [{ id: `${areaId}-e1`, kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "destroy", all: true, filter: { maxBp: 6000 } } }] } as never)
console.log("=== 005-2 広がり：光導スピリットの範囲の破壊で、相手のアルティメット（BP5000）も破壊される ===")
scenario({
    name: "sd27-005-2-area",
    start: { interactive: true, me: { ultimates: [{ card: U005, cores: 1 }], hand: [areaId] }, opp: oppField },
    steps: summon0,
    expect: [`自分.手札: 光導範囲破壊役 → なし`, "相手.敵U.場所: アルティメット → なし", "相手.敵スピリットA.場所: フィールド → なし", "相手.敵スピリットB.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(eu, foe3, foe3)}`],
    ignore: sm("光導範囲破壊役", "^自分\\.光導範囲破壊役\\.場所$"),
})
const dutyId = "TEST-DUTY-ATTACKER"
CARD_DB.set(dutyId, { ...getCard(LD), cardId: dutyId, name: "光導義務役", effects: [{ id: `${dutyId}-e1`, kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "timedEffect", content: [{ type: "opponentMustBlock" }], duration: "battle", target: "self" } }] } as never)
console.log("=== 005-2 広がり：光導スピリットの『ブロックしなければならない』は相手のアルティメットにも掛かる（ブロックしない選択ができない） ===")
scenario({
    name: "sd27-005-2-duty",
    start: { interactive: true, phase: "attack", me: { ultimates: [{ card: U005, cores: 1 }], spirits: [{ card: dutyId, label: "義務役" }] }, opp: { ultimates: [{ card: eu, label: "敵U" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("義務役") })
        t.closeFlash()
        t.actRejected("opp", { type: "takeLife" })
    },
    expect: ["自分.義務役.疲労: false → true"],
    ignore: sm("義務役"),
})

console.log("すべてのチェックに合格しました 🎉（part1126）")
