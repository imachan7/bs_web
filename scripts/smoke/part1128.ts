// smoke パート1128（SD28 緑 001〜004：処理順の表 SD28_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import {
    BURST_D, BURST_D_NAME, C001, C002, C003, C004, FLAME, G3, GSP4, HAMU_SP, KARA_SP, KARA_U, LIFECHAIN, N001, N002, N003, N004, NOISE, OTHER_U, RIBBON, U010, U_ONE, U_TWO, UG6, ULT_BRAVE, VAN, B3, R3,
    foe, foeName, foeUlt, gone, nm, pickLabel, scenario, settle, sokuSpiritScenes, tired, top, tryAct, tryAns, skip, verifyParts, verifySD28,
} from "./sd28green"
import type { InstanceSpec, ScenarioCtx } from "./sd28green"
import { CARD_DB } from "../../server/src/logic/GameState"
import { getCard } from "./helpers"

console.log("=== 前提: カードの機械確認 ===")
verifySD28()
verifyParts()

const ign = (name: string, side: "自分" | "相手" = "自分") => new RegExp(`${NOISE.source}|^${side}\\.${name}\\.(疲労|コア|Lv|BP)$`)
const GNAME = "ヘラクレス・ジオ"

// ---- 001 ギガンティア・カミキリー（スピリット・コスト1・殻人・Lv1＝1コア BP2000） ----
console.log("=== 001-1 動く／動かない：フラッシュ【神速】（リザーブのコアだけで召喚できる。足りなければ場のコアがあっても召喚できない） ===")
sokuSpiritScenes(C001, N001, 1, 2000)

// ---- 002 コクワン（スピリット・コスト1・刃虫・Lv1＝1コア／Lv2＝3コア。シンボル緑1つ） ----
// 002-1：【スピリットソウル：緑】自分がアルティメットカードを召喚するとき、このスピリットに緑のシンボル1つを追加する
console.log("=== 002-1 動く：緑のシンボルが1つ足され、コスト6・軽減：緑4つのアルティメットがリザーブ5個で召喚できる ===")
scenario({
    name: "sd28-002-1-one",
    start: { me: { spirits: [{ card: C002, label: "コクワン" }], hand: [UG6], reserve: 5 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: ["自分.手札: 緑コスト6のU → なし", "自分.緑コスト6のU.場所: なし → アルティメット"],
    ignore: ign("緑コスト6のU"),
})
console.log("=== 002-1 動く：2体いれば2つ足される（リザーブ3個で召喚できる） ===")
scenario({
    name: "sd28-002-1-two",
    start: { me: { spirits: [{ card: C002, label: "a" }, { card: C002, label: "b" }], hand: [UG6], reserve: 3 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: ["自分.手札: 緑コスト6のU → なし", "自分.緑コスト6のU.場所: なし → アルティメット"],
    ignore: ign("緑コスト6のU"),
})
console.log("=== 002-1 動かない：足されるのは1つだけなので、リザーブ4個では足りず召喚できない ===")
scenario({
    name: "sd28-002-1-one-short",
    start: { me: { spirits: [{ card: C002, label: "コクワン" }], hand: [UG6], reserve: 4 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 002-1 動かない：召喚後はシンボルが元の数に戻る（1回目の召喚後、2枚目はリザーブ5個では召喚できない） ===")
scenario({
    name: "sd28-002-1-revert",
    // 召喚コストは場のコアからも払える（基本ルール）ので、1枚目で場のコアも含めて払い切り、2枚目が本当に払えない盤面にする
    start: { me: { spirits: [{ card: C002, label: "コクワン" }], hand: [UG6, UG6], reserve: 5 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: 緑コスト6のU、緑コスト6のU → 緑コスト6のU", "自分.緑コスト6のU.場所: なし → アルティメット"],
    ignore: ign("緑コスト6のU"),
})
console.log("=== 002-1 動かない：スピリットカードの召喚では足されない（リザーブ3個では召喚できない） ===")
scenario({
    name: "sd28-002-1-spirit",
    start: { me: { spirits: [{ card: C002, label: "コクワン" }], hand: [GSP4], reserve: 3 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 002-1 動かない：手札にあるだけ（場にいない）では足されない ===")
scenario({
    name: "sd28-002-1-in-hand",
    start: { me: { hand: [C002, UG6], reserve: 6 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 1 }),
    expect: [],
})

// 002-2：Lv1･Lv2『このスピリットの破壊時』相手の合体していないアルティメット1体を疲労させる
const d2 = (cores: number, oppU: InstanceSpec[], oppSpirits: InstanceSpec[] = [], oppHand: string[] = []) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C002, cores, label: "コクワン" }] },
    opp: { spirits: [{ card: foe(5000), label: "攻撃役" }, ...oppSpirits], ultimates: oppU, hand: oppHand },
})
const U3 = foeUlt(3000)
const UN = `敵アルティメットBP3000`
const blockDie = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id("コクワン") })
    t.closeFlash()
    pickLabel(t, "敵U")
    t.closeFlash()
}
const died = [tired("相手", "攻撃役"), gone("自分", "コクワン"), `自分.トラッシュ: なし → ${N002}`]
console.log("=== 002-2 動く：Lv2 でブロックして破壊され、相手の合体していないアルティメットを疲労させる ===")
scenario({ name: "sd28-002-2-ok", start: d2(3, [{ card: U3, label: "敵U" }]), steps: blockDie, expect: [...died, tired("相手", "敵U")], ignore: NOISE })
console.log("=== 002-2 動く：Lv1 でも発揮する ===")
scenario({ name: "sd28-002-2-lv1", start: d2(1, [{ card: U3, label: "敵U" }]), steps: blockDie, expect: [...died, tired("相手", "敵U")], ignore: NOISE })
console.log("=== 002-2 動く：相手の効果（マジック）で破壊されたときも発揮する ===")
scenario({
    name: "sd28-002-2-by-magic",
    start: { ...d2(3, [{ card: U3, label: "敵U" }], [], [FLAME]), opp: { spirits: [{ card: foe(1000), label: "攻撃役" }], ultimates: [{ card: U3, label: "敵U" }], hand: [FLAME] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("コクワン") })
        pickLabel(t, "敵U")
        t.closeFlash()
        tryAct(t, "me", { type: "takeLife" })
    },
    expect: [tired("相手", "攻撃役"), gone("自分", "コクワン"), `自分.トラッシュ: なし → ${N002}`, tired("相手", "敵U"), "自分.ライフ: 5 → 4", "相手.手札: フレイムサイクロン → なし", "相手.トラッシュ: なし → フレイムサイクロン"],
    ignore: NOISE,
})
console.log("=== 002-2 動かない：相手のアルティメットが合体していれば候補に出ず不発 ===")
scenario({
    name: "sd28-002-2-combined",
    start: d2(3, [{ card: U3, label: "敵U", brave: { card: ULT_BRAVE, label: "合体役" } }]),
    steps: blockDie,
    expect: died,
    ignore: NOISE,
})
console.log("=== 002-2 動かない：相手のスピリットしかいなければ不発（アルティメットではないので疲労しない） ===")
scenario({ name: "sd28-002-2-spirit-only", start: d2(3, [], [{ card: foe(1000), label: "控え" }]), steps: blockDie, expect: died, ignore: NOISE })
console.log("=== 002-2 動かない：相手のアルティメットが疲労状態なら選べず、そのまま ===")
scenario({ name: "sd28-002-2-rested", start: d2(3, [{ card: U3, label: "敵U", rested: true }]), steps: blockDie, expect: died, ignore: NOISE })

// ---- 003 ウスバアゲハ（スピリット・コスト3・刃虫・Lv1＝1コア／Lv2＝2コア） ----
// 003-1：Lv1･Lv2『このスピリットの召喚時』ボイドからコア1個を自分のリザーブに置く
console.log("=== 003-1 動く：召喚してリザーブが1個増える（コスト3＋Lv1 の1個を払って 10 → 6、そこへ +1） ===")
scenario({
    name: "sd28-003-1-ok",
    start: { me: { hand: [C003] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${N003} → なし`, `自分.${N003}.場所: なし → フィールド`, "自分.リザーブ: 10 → 7", "自分.トラッシュのコア: 0 → 3"],
    ignore: ign(N003),
})
console.log("=== 003-1 動く：ソウルコアがリザーブにあっても、ボイドから通常のコアが1個増える ===")
scenario({
    name: "sd28-003-1-soulcore",
    start: { me: { hand: [C003], soulCore: "リザーブ" } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${N003} → なし`, `自分.${N003}.場所: なし → フィールド`, "自分.リザーブ: 10 → 7", "自分.トラッシュのコア: 0 → 3", `自分.ソウルコア: リザーブ → 自分.${N003}`], // 自動召喚の維持コアはソウルコア優先（#1096）
    ignore: ign(N003),
})
console.log("=== 003-1 動かない：場にいる 003 は、別のスピリットの召喚では発揮しない ===")
scenario({
    name: "sd28-003-1-other-summon",
    start: { me: { spirits: [{ card: C003 }], hand: [VAN] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: ["自分.手札: ロクケラトプス → なし", "自分.ロクケラトプス.場所: なし → フィールド", "自分.リザーブ: 10 → 8", "自分.トラッシュのコア: 0 → 1"],
    ignore: ign("ロクケラトプス"),
})

// 003-2：Lv2 系統「殻人」を持つ自分のアルティメットがバトルしている間、相手はバーストを発動できない
const nb = (cores: number, atk: string, atkSpec: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C003, cores, label: N003 }, ...(atk === "spirit" ? [{ card: KARA_SP, label: "攻撃役" }] : [])], ultimates: atk === "ult" ? [{ card: KARA_U, label: "攻撃役", ...atkSpec }] : [] },
    opp: { spirits: [{ card: foe(1000), label: "ブロッカー" }], burst: BURST_D },
})
const nbFlow = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    t.closeFlash()
    settle(t, 4)
}
const nbBase = [tired("自分", "攻撃役"), gone("相手", "ブロッカー")]
const trashBlocker = `相手.トラッシュ: なし → ${foeName(1000)}`
const burstFires = ["相手.バースト: 破壊後ドロー → なし", `相手.トラッシュ: なし → ${nm(BURST_D, foe(1000))}`, "相手.手札: なし → ロクケラトプス", "相手.デッキ枚数: 40 → 39"]
console.log("=== 003-2 動く：Lv2 で殻人のアルティメットがアタックしてバトルしている間、相手のバーストが発動できない（ブロッカー破壊後のバースト） ===")
scenario({ name: "sd28-003-2-lock", start: nb(2, "ult"), steps: nbFlow, expect: [...nbBase, trashBlocker], ignore: NOISE })
console.log("=== 003-2 動かない：Lv1 では発動できる ===")
scenario({ name: "sd28-003-2-lv1", start: nb(1, "ult"), steps: nbFlow, expect: [...nbBase, ...burstFires], ignore: NOISE })
console.log("=== 003-2 動かない：殻人でないアルティメットのバトルでは発動できる ===")
scenario({ name: "sd28-003-2-other-ult", start: { ...nb(2, "ult"), me: { spirits: [{ card: C003, cores: 2, label: N003 }], ultimates: [{ card: OTHER_U, label: "攻撃役" }] } }, steps: nbFlow, expect: [...nbBase, ...burstFires], ignore: NOISE })
console.log("=== 003-2 動かない：殻人のスピリット（アルティメットでない）のバトルでは発動できる ===")
scenario({ name: "sd28-003-2-spirit", start: nb(2, "spirit"), steps: nbFlow, expect: [...nbBase, ...burstFires], ignore: NOISE })


// 003-2（2026-11-29 ユーザー確認）：ライフが減るのはバトル解決時。ライフ減少後のバーストもバトル中なので、封じられる
const BURST_L = "TEST-BURST-L"
CARD_DB.set(BURST_L, { ...getCard("SD06-016"), cardId: BURST_L, name: "ライフ減少後ドロー", cost: 1, reduction: [], effects: [{ id: "TBL-e1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } }] } as never)
const lf = (cores: number, ult: string) => ({
    phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C003, cores, label: N003 }], ultimates: [{ card: ult, label: "攻撃役" }] },
    opp: { burst: BURST_L },
})
const lfFlow = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("opp", { type: "takeLife" })
    settle(t, 4)
}
console.log("=== 003-2 動く：ブロックされずライフが減っても、相手の【バースト：自分のライフ減少後】は発動できない（確認が出ず、セットされたまま） ===")
scenario({ name: "sd28-003-2-life-lock", start: lf(2, KARA_U), steps: lfFlow, expect: [tired("自分", "攻撃役"), "相手.ライフ: 5 → 4"], ignore: NOISE })
console.log("=== 003-2 動かない：Lv1 なら同じ盤面でライフ減少後のバーストが発動できる ===")
scenario({ name: "sd28-003-2-life-lv1", start: lf(1, KARA_U), steps: lfFlow, expect: [tired("自分", "攻撃役"), "相手.ライフ: 5 → 4", "相手.バースト: ライフ減少後ドロー → なし", `相手.トラッシュ: なし → ${nm(BURST_L)}`, "相手.手札: なし → ロクケラトプス", "相手.デッキ枚数: 40 → 39"], ignore: NOISE })
console.log("=== 003-2 動かない：殻人でないアルティメットなら Lv2 でも発動できる ===")
scenario({ name: "sd28-003-2-life-other", start: lf(2, OTHER_U), steps: lfFlow, expect: [tired("自分", "攻撃役"), "相手.ライフ: 5 → 4", "相手.バースト: ライフ減少後ドロー → なし", `相手.トラッシュ: なし → ${nm(BURST_L)}`, "相手.手札: なし → ロクケラトプス", "相手.デッキ枚数: 40 → 39"], ignore: NOISE })

// ---- 004 アカガネ（スピリット・コスト3・護将/殻人・Lv1＝1コア BP3000／Lv2＝3コア BP5000） ----
// 004-1：Lv1･Lv2 このスピリットは、相手の効果で破壊されない
const im = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { spirits: [{ card: C004, label: N004 }], ...me }, opp })
const oppAtk = { spirits: [{ card: foe(1000), label: "攻撃役" }] }
console.log("=== 004-1 動く：相手のマジックの破壊効果を受けない（対象には選べるが破壊されない） ===")
scenario({
    name: "sd28-004-1-magic",
    start: im({}, { ...oppAtk, hand: [FLAME] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(N004) })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "me", { type: "takeLife" })
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", "相手.手札: フレイムサイクロン → なし", "相手.トラッシュ: なし → フレイムサイクロン"],
    ignore: NOISE,
})
console.log("=== 004-1 動く：相手のアルティメットの召喚時の破壊効果も受けない（アルティメットの効果も相手の効果） ===")
scenario({
    name: "sd28-004-1-ult",
    start: { turn: "opp", interactive: true, me: { spirits: [{ card: C004, label: N004 }] }, opp: { hand: [U010], spirits: [{ card: VAN, label: "条件" }] } },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
        pickLabel(t, N004)
        settle(t, 4)
    },
    expect: ["相手.手札: アルティメット・マ・グー → なし", "相手.アルティメット・マ・グー.場所: なし → アルティメット"],
    ignore: ign("アルティメット・マ・グー", "相手"),
})
console.log("=== 004-1 動かない：バトルで BP 比較に負ければ破壊される（Lv1＝BP3000 に BP5000 のアタック） ===")
scenario({
    name: "sd28-004-1-battle",
    start: im({}, { spirits: [{ card: foe(5000), label: "攻撃役" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(N004) })
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), gone("自分", N004), `自分.トラッシュ: なし → ${N004}`],
    ignore: NOISE,
})
console.log("=== 004-1 動かない：自分の効果（自分のマジック）での破壊は受ける ===")
scenario({
    name: "sd28-004-1-own-effect",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C004, label: N004 }, { card: VAN, label: "攻撃役" }], hand: [FLAME] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(N004) })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
    },
    expect: [tired("自分", "攻撃役"), gone("自分", N004), `自分.トラッシュ: なし → ${nm(C004, FLAME)}`, "自分.手札: フレイムサイクロン → なし", "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 004-1 動かない：相手の「手札に戻す」は受ける（破壊以外の効果） ===")
scenario({
    name: "sd28-004-1-bounce",
    start: im({}, { ...oppAtk, hand: [RIBBON] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(N004) })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "me", { type: "takeLife" })
    },
    expect: [tired("相手", "攻撃役"), gone("自分", N004), `自分.手札: なし → ${N004}`, "自分.ライフ: 5 → 4", "相手.手札: ドリームリボン → なし", "相手.トラッシュ: なし → ドリームリボン"],
    ignore: NOISE,
})

// 004-2：Lv2『お互いのアタックステップ』自分の緑のカードが相手のUトリガーでトラッシュに置かれたとき、Uトリガー後、それらのカードすべてを手札に加えることができる
const U1N = "Uトリガー1枚のU"
const UTN = "WUトリガーのU"
const u2 = (cores: number, deck: string[], oppU: string) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C004, cores, label: N004 }], deck: top(...deck) },
    opp: { ultimates: [{ card: oppU, label: "敵U" }] },
})
const u2Flow = (t: ScenarioCtx, decline = false): void => {
    t.act("opp", { type: "attack", instanceId: t.id("敵U") })
    if (decline) tryAns(t, skip)
    else settle(t, 4)
    t.closeFlash()
    settle(t, 3)
    tryAct(t, "me", { type: "takeLife" })
}
const u2Base = [tired("相手", "敵U"), "自分.ライフ: 5 → 4"]
console.log("=== 004-2 動く：Lv2 で相手のUトリガーで置かれた緑のスピリットカードを、確認して手札に加える ===")
scenario({ name: "sd28-004-2-one", start: u2(3, [G3], U_ONE), steps: (t) => u2Flow(t), expect: [...u2Base, "自分.デッキ枚数: 40 → 39", `自分.手札: なし → ${GNAME}`], ignore: NOISE })
console.log("=== 004-2 動く：WU で緑のスピリットと緑のマジックが置かれたら、2枚とも手札に加える ===")
scenario({ name: "sd28-004-2-two", start: u2(3, [G3, LIFECHAIN], U_TWO), steps: (t) => u2Flow(t), expect: [...u2Base, "自分.デッキ枚数: 40 → 38", `自分.手札: なし → ${nm(G3, LIFECHAIN)}`], ignore: NOISE })
console.log("=== 004-2 動かない：緑でないカードは加えない（緑と青が置かれたら緑だけ） ===")
scenario({ name: "sd28-004-2-mixed", start: u2(3, [G3, B3], U_TWO), steps: (t) => u2Flow(t), expect: [...u2Base, "自分.デッキ枚数: 40 → 38", `自分.手札: なし → ${GNAME}`, `自分.トラッシュ: なし → ${nm(B3)}`], ignore: NOISE })
console.log("=== 004-2 動かない：Lv1 では発揮しない（置かれた緑のカードはトラッシュのまま） ===")
scenario({ name: "sd28-004-2-lv1", start: u2(1, [G3], U_ONE), steps: (t) => u2Flow(t), expect: [...u2Base, "自分.デッキ枚数: 40 → 39", `自分.トラッシュ: なし → ${GNAME}`], ignore: NOISE })
console.log("=== 004-2 動かない：確認を断れば加えない ===")
scenario({ name: "sd28-004-2-decline", start: u2(3, [G3], U_ONE), steps: (t) => u2Flow(t, true), expect: [...u2Base, "自分.デッキ枚数: 40 → 39", `自分.トラッシュ: なし → ${GNAME}`], ignore: NOISE })
console.log("=== 004-2 動かない：自分のUトリガーで相手のデッキの緑のカードが置かれても（自分のカードではない）手札に加えない ===")
scenario({
    name: "sd28-004-2-own-u",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C004, cores: 3, label: N004 }], ultimates: [{ card: U_ONE, label: "自分のU" }] }, opp: { deck: top(G3) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("自分のU") })
        settle(t, 3)
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
    },
    expect: [tired("自分", "自分のU"), "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${GNAME}`, "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
void HAMU_SP
void R3
void UG6
void OTHER_U
void BURST_D_NAME
void UN
void U1N
void UTN
void top
void [U010, GSP4, KARA_SP, LIFECHAIN]

console.log("すべてのチェックに合格しました 🎉（part1128）")
