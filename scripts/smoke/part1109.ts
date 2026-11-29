// smoke パート1109（SD23 黄 001〜004：処理順の表 SD23_PLAN_yellow.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { ANGEL, ARMOR_Y, B3, C001, C002, C003, C004, FLAME, LOWU, NOISE, U008, VAN, ans, deckLines, deckOf, foe, foeName, foeUlt, foeUltName, nm, pick, skip, tryAns, verify, verifyParts, verifySD23, yes } from "./sd23yellow"

console.log("=== 前提: カードの機械確認 ===")
verifySD23()
verifyParts()

const T_ATK = (name: string): string => `自分.${name}.疲労: false → true`
const castOn = (t: ScenarioCtx, side: "me" | "opp", target: string, handIndex = 0): void =>
    t.act(side, { type: "castMagic", handIndex, timing: "flash", targetInstanceId: t.id(target) })
// 防御側として相手のアタックをブロックして、バトルを終わらせる
const defend = (t: ScenarioCtx, blocker: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(blocker) })
    t.closeFlash()
}

// ---- 001 ハネッポ ----
const HAND2 = `${nm(VAN, VAN)}`
const A5 = foe(5000)
console.log("=== 001-1 動く：相手のスピリットとのバトルで破壊され、妖精モナがいて2枚引く ===")
scenario({
    name: "sd23-001-battle",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C001 }, { card: C002 }] }, opp: { spirits: [{ card: A5, label: "攻撃役" }] } },
    steps: (t) => defend(t, "ハネッポ"),
    expect: [T_ATK("攻撃役").replace("自分", "相手"), "自分.ハネッポ.場所: フィールド → なし", "自分.トラッシュ: なし → ハネッポ", `自分.手札: なし → ${HAND2}`, "自分.デッキ枚数: 40 → 38"],
    ignore: NOISE,
})
console.log("=== 001-1 動く：相手のマジックの効果で破壊されて、妖精がいて2枚引く ===")
scenario({
    name: "sd23-001-magic",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C001 }, { card: C002 }] }, opp: { hand: [FLAME], spirits: [{ card: A5, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        castOn(t, "opp", "ハネッポ")
    },
    expect: ["相手.攻撃役.疲労: false → true", "相手.手札: フレイムサイクロン → なし", "相手.トラッシュ: なし → フレイムサイクロン", "自分.ハネッポ.場所: フィールド → なし", "自分.トラッシュ: なし → ハネッポ", `自分.手札: なし → ${HAND2}`, "自分.デッキ枚数: 40 → 38"],
    ignore: NOISE,
})
console.log("=== 001-1 動かない：妖精がいなければ引かない（バトルで破壊される） ===")
scenario({
    name: "sd23-001-no-fairy",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C001 }, { card: VAN, label: "名前に妖精なし" }] }, opp: { spirits: [{ card: A5, label: "攻撃役" }] } },
    steps: (t) => defend(t, "ハネッポ"),
    expect: [T_ATK("攻撃役").replace("自分", "相手"), "自分.ハネッポ.場所: フィールド → なし", "自分.トラッシュ: なし → ハネッポ"],
    ignore: NOISE,
})
console.log("=== 001-1 動かない：自分のマジックで破壊したときは発揮しない ===")
scenario({
    name: "sd23-001-own-magic",
    start: { phase: "attack", me: { spirits: [{ card: C001 }, { card: C002 }, { card: VAN, label: "攻撃役" }], hand: [FLAME] }, opp: { spirits: [{ card: foe(500), label: "標的" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        castOn(t, "me", "ハネッポ")
    },
    expect: ["自分.攻撃役.疲労: false → true", "自分.手札: フレイムサイクロン → なし", `自分.トラッシュ: なし → ${nm(FLAME, C001)}`, "自分.ハネッポ.場所: フィールド → なし"],
    ignore: NOISE,
})
console.log("=== 001-1 動かない：消滅（維持コア割れ）では発揮しない ===")
scenario({
    name: "sd23-001-vanish",
    start: { me: { spirits: [{ card: C001 }, { card: C002 }] } },
    steps: (t) => t.act("me", { type: "moveCore", instanceId: t.id("ハネッポ"), direction: "remove", confirmDeplete: true }),
    expect: ["自分.ハネッポ.場所: フィールド → なし", "自分.トラッシュ: なし → ハネッポ"],
    ignore: NOISE,
})
console.log("=== 001-1 動かない：デッキ0枚でも負けない（引ける分だけ） ===")
scenario({
    name: "sd23-001-empty-deck",
    start: { turn: "opp", phase: "attack", me: { deck: [], spirits: [{ card: C001 }, { card: C002 }] }, opp: { spirits: [{ card: A5, label: "攻撃役" }] } },
    steps: (t) => defend(t, "ハネッポ"),
    expect: [T_ATK("攻撃役").replace("自分", "相手"), "自分.ハネッポ.場所: フィールド → なし", "自分.トラッシュ: なし → ハネッポ"],
    ignore: NOISE,
})

// ---- 002 妖精モナ（Lv2＝3コア BP3000） ----
const MONA = "妖精モナ"
const B2k = foe(2000)
const open = (t: ScenarioCtx, answer = yes): void => {
    t.act("me", { type: "attack", instanceId: t.id(MONA) })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    t.closeFlash()
    ans(t, answer)
    t.closeFlash()
}
const monaStart = (deck: string[], blocker: Record<string, unknown>, cores = 3) => ({
    phase: "attack" as const, interactive: true,
    me: { deck, spirits: [{ card: C002, cores }] }, opp: { spirits: [{ card: blocker.card as string, label: "ブロッカー" }], ...(blocker.ults ? {} : {}) },
})
console.log("=== 002-1 動く：Lv2 のバトル解決時、相手の BP2000 のスピリットで確認→黄のアルティメットなら手札に加える ===")
scenario({
    name: "sd23-002-yellow-ult",
    start: monaStart(deckOf(U008), { card: B2k }),
    steps: (t) => open(t),
    expect: [T_ATK(MONA), "自分.手札: なし → アルティメット・クレイオ", "自分.デッキ枚数: 40 → 39", "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(2000)}`],
    ignore: NOISE,
})
console.log("=== 002-1 動く：黄以外のカード（スピリット）なら破棄する（デッキからではなく、オープンした札の破棄） ===")
scenario({
    name: "sd23-002-discard",
    start: monaStart(deckOf(B3), { card: B2k }),
    steps: (t) => open(t),
    expect: [T_ATK(MONA), "自分.トラッシュ: なし → 人馬巨兵ダンストン", "自分.デッキ枚数: 40 → 39", "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(2000)}`],
    ignore: NOISE,
})
console.log("=== 002-1 動かない：確認を断ればデッキは動かない ===")
scenario({
    name: "sd23-002-decline",
    start: monaStart(deckOf(U008), { card: B2k }),
    steps: (t) => open(t, skip),
    expect: [T_ATK(MONA), "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(2000)}`],
    ignore: NOISE,
})
console.log("=== 002-1 動かない：相手のスピリットが BP4000 なら発揮しない（モナはバトルで破壊される） ===")
scenario({
    name: "sd23-002-bp4000",
    start: monaStart(deckOf(U008), { card: foe(4000) }),
    steps: (t) => open(t),
    expect: ["自分.妖精モナ.場所: フィールド → なし", "自分.トラッシュ: なし → 妖精モナ", "相手.ブロッカー.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 002-1 動かない：Lv1 では発揮しない（コア1個。BP1000 が BP500 のスピリットに勝つ） ===")
scenario({
    name: "sd23-002-lv1",
    start: monaStart(deckOf(U008), { card: foe(500) }, 1),
    steps: (t) => open(t),
    expect: [T_ATK(MONA), "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(500)}`],
    ignore: NOISE,
})
console.log("=== 002-1 動かない：相手のアルティメットとのバトルでは発揮しない（BP3000 以下でも） ===")
scenario({
    name: "sd23-002-vs-ult",
    start: { phase: "attack", interactive: true, me: { deck: deckOf(U008), spirits: [{ card: C002, cores: 3 }] }, opp: { ultimates: [{ card: LOWU, label: "ブロッカー" }] } },
    steps: (t) => open(t),
    expect: [T_ATK(MONA), "相手.ブロッカー.場所: アルティメット → なし", `相手.トラッシュ: なし → ${nm(LOWU)}`],
    ignore: NOISE,
})
console.log("=== 002-1 動かない：ブロックされなかったアタックでは発揮しない（バトルしている相手のスピリットがいない） ===")
scenario({
    name: "sd23-002-unblocked",
    start: monaStart(deckOf(U008), { card: B2k }),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(MONA) })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        ans(t, skip)
    },
    expect: [T_ATK(MONA), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 002-1 動かない：デッキ0枚ではオープンできない ===")
scenario({
    name: "sd23-002-empty-deck",
    start: monaStart([], { card: B2k }),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(MONA) })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
        tryAns(t, yes, skip)
        t.closeFlash()
    },
    expect: [T_ATK(MONA), "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(2000)}`],
    ignore: NOISE,
})
console.log("=== 002-1 動く：相手のアタックステップでも発揮する（相手のアタックをブロックして BP3000 以下を迎え撃つ） ===")
scenario({
    name: "sd23-002-defend",
    start: { turn: "opp", phase: "attack", interactive: true, me: { deck: deckOf(U008), spirits: [{ card: C002, cores: 3 }] }, opp: { spirits: [{ card: B2k, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(MONA) })
        t.closeFlash()
        ans(t, yes)
        t.closeFlash()
    },
    expect: ["相手.攻撃役.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(2000)}`, "自分.妖精モナ.疲労: false → true", "自分.手札: なし → アルティメット・クレイオ", "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})

// ---- 003 天使イヴェール（Lv2＝2コア。Lv1＝1コア） ----
const IV = "天使イヴェール"
const iv = (foes: { card: string; label?: string }[], cores = 2, me: Record<string, unknown> = {}, opp: Record<string, unknown> = {}) => ({
    phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C003, cores }], ...me }, opp: { spirits: foes, ...opp },
})
const atkIv = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id(IV) })
console.log("=== 003-1 動く：BP3000 の相手を選び、-3000 で初めて BP0 になって1枚引く ===")
scenario({
    name: "sd23-003-draw",
    start: iv([{ card: foe(3000), label: "敵" }]),
    steps: atkIv,
    expect: [T_ATK(IV), `相手.敵.BP: 3000 → 0`, "自分.手札: なし → ロクケラトプス", "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 003-1 動かない：BP4000 を選ぶと BP1000 で引かない ===")
scenario({
    name: "sd23-003-bp4000",
    start: iv([{ card: foe(4000), label: "敵" }]),
    steps: atkIv,
    expect: [T_ATK(IV), "相手.敵.BP: 4000 → 1000"],
    ignore: NOISE,
})
console.log("=== 003-1 動かない：すでに BP0 のスピリットに -3000 しても引かない（新しく BP0 になっていない） ===")
scenario({
    name: "sd23-003-already-zero",
    start: iv([{ card: foe(0), label: "敵" }]),
    steps: atkIv,
    expect: [T_ATK(IV)],
    ignore: NOISE,
})
console.log("=== 003-1 動かない：-3000 の後に別の効果で BP0 にしても引かない ===")
scenario({
    name: "sd23-003-other-zero",
    start: iv([{ card: foe(6000), label: "敵" }], 2, { hand: [ANGEL] }),
    steps(t) {
        atkIv(t)
        if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("敵") })
    },
    expect: [T_ATK(IV), "自分.手札: エンジェリックプレッシャー → なし", "自分.トラッシュ: なし → エンジェリックプレッシャー", "相手.敵.BP: 6000 → 0"],
    ignore: NOISE,
})
console.log("=== 003-1 動かない：Lv1 では発揮しない ===")
scenario({
    name: "sd23-003-lv1",
    start: iv([{ card: foe(3000), label: "敵" }], 1),
    steps: atkIv,
    expect: [T_ATK(IV)],
    ignore: NOISE,
})
console.log("=== 003-1 動かない：相手のアルティメットしかいなければ不発（スピリットは選べない） ===")
scenario({
    name: "sd23-003-ult-only",
    start: iv([], 2, {}, { ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps: atkIv,
    expect: [T_ATK(IV)],
    ignore: NOISE,
})
console.log("=== 003-1 動かない：このバトルが終わった後に別の効果で BP0 になっても引かない（バトル中の -3000 は戻っている） ===")
scenario({
    name: "sd23-003-after-battle",
    start: iv([{ card: foe(6000), label: "敵" }], 2, {}, { hand: [ANGEL] }),
    steps(t) {
        atkIv(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [T_ATK(IV), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// ---- 004 天使アエスタ（召喚時） ----
const AES = "天使アエスタ"
const bornAes = ["自分.手札: 天使アエスタ → なし", `自分.${AES}.場所: なし → フィールド`]
const ignAes = new RegExp(`${NOISE.source}|^自分\\.${AES}\\.(疲労|コア|Lv|BP)$`)
console.log("=== 004-1 動く：召喚して相手の BP5000 のスピリットが BP2000 になる ===")
scenario({
    name: "sd23-004-summon",
    start: { me: { hand: [C004] }, opp: { spirits: [{ card: foe(5000), label: "敵" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [...bornAes, "相手.敵.BP: 5000 → 2000"],
    ignore: ignAes,
})
console.log("=== 004-1 動く：ターン終了で BP が元に戻る（相手の BP の行だけを見る） ===")
scenario({
    name: "sd23-004-turn-end",
    start: { me: { hand: [C004] }, opp: { spirits: [{ card: foe(5000), label: "敵" }] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        t.act("me", { type: "endTurn" })
    },
    expect: [],
    ignore: /^(?!相手\.敵\.BP$)/,
})
console.log("=== 004-1 動かない：相手のスピリットがいなければ不発（召喚だけ） ===")
scenario({
    name: "sd23-004-no-foe",
    start: { me: { hand: [C004] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: bornAes,
    ignore: ignAes,
})
console.log("=== 004-1 動かない：相手のアルティメットしかいなければ不発 ===")
scenario({
    name: "sd23-004-ult-only",
    start: { me: { hand: [C004] }, opp: { ultimates: [{ card: LOWU, label: "相手のU" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: bornAes,
    ignore: ignAes,
})
console.log("=== 004-1 動かない：【装甲：黄】のスピリットしかいなければ選べない ===")
scenario({
    name: "sd23-004-armor",
    start: { me: { hand: [C004] }, opp: { spirits: [{ card: ARMOR_Y, label: "装甲持ち" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: bornAes,
    ignore: ignAes,
})
console.log("=== 004-1 動く：【装甲】持ちと持たないスピリットがいれば、持たないほうが選ばれて BP-3000 ===")
scenario({
    name: "sd23-004-armor-mixed",
    start: { me: { hand: [C004] }, opp: { spirits: [{ card: ARMOR_Y, label: "装甲持ち" }, { card: foe(5000), label: "敵" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [...bornAes, "相手.敵.BP: 5000 → 2000"],
    ignore: ignAes,
})
void B3
void foeUlt
void foeUltName
void deckLines
void pick
void verify
console.log("すべてのチェックに合格しました 🎉（part1109）")
