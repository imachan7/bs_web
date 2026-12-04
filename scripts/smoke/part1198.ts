// smoke パート1198（PROMO14 u09 SJ14-19〜29：新しく足した部品 refresh.thenBpIfCombined（19）・timed uTriggerDestroyBpBonus（27-3）と、ヒット札コストの分岐（26）。docs/design/PROMO14_PLAN_SJ.md）
import { assert, effectiveBp, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import { ans, B2, B3, B5, BRAVE3, MAGIC_BURST, NOISE, nm, top, verify, yes } from "./sd24blue"

const MAGIC19 = "SJ14-19"
const U26 = "SJ14-26"
const U27 = "SJ14-27"
const RED_BRAVE = BRAVE3 // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    verify(MAGIC19, "セイクリッドスラッシュ", "magic", 5, "white")
    verify(U26, "アルティメット・ベルペンタン", "ultimate", 6, "yellow")
    verify(U27, "アルティメット・シャイニングドラゴン", "ultimate", 6, "red")
    verify(RED_BRAVE, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
}
const BP9 = "TEST-BP9" // 実効BP9000の偽スピリット（27-3 の上限 5000→15000 の境目）
CARD_DB.set(BP9, { ...getCard(B5), cardId: BP9, name: "九千", levels: [{ level: 1, cores: 1, bp: 9000 }] })
const BP16 = "TEST-BP16" // 15000 を超える偽スピリット
CARD_DB.set(BP16, { ...getCard(B5), cardId: BP16, name: "一万六千", levels: [{ level: 1, cores: 1, bp: 16000 }] })

console.log("=== 19 動く：疲労した合体スピリットを回復させ、このターンの間BP+5000 ===")
scenario({
    name: "sj14-19-combined",
    start: { me: { hand: [MAGIC19], spirits: [{ card: B5, rested: true, brave: { card: RED_BRAVE } }] } },
    steps(t) {
        const before = effectiveBp(t.state, t.me, t.inst("戦闘獣バン・ファロー"))
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(effectiveBp(t.state, t.me, t.inst("戦闘獣バン・ファロー")) === before + 5000, "回復した合体スピリットのBPが+5000")
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: true → false", "自分.戦闘獣バン・ファロー.BP: 6000 → 11000", "自分.手札: セイクリッドスラッシュ → なし", "自分.トラッシュ: なし → セイクリッドスラッシュ"],
    ignore: NOISE,
})

console.log("=== 19 動かない：回復させたのが合体していないスピリットならBP+は無い ===")
scenario({
    name: "sj14-19-plain",
    start: { me: { hand: [MAGIC19], spirits: [{ card: B5, rested: true }] } },
    steps(t) {
        const before = effectiveBp(t.state, t.me, t.inst("戦闘獣バン・ファロー"))
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(effectiveBp(t.state, t.me, t.inst("戦闘獣バン・ファロー")) === before, "合体していなければBPは変わらない")
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: true → false", "自分.手札: セイクリッドスラッシュ → なし", "自分.トラッシュ: なし → セイクリッドスラッシュ"],
    ignore: NOISE,
})

console.log("=== 19 動かない：自分のスピリットがいなければ使用できない（疲労済みの回復も対象に選べる＝BS02-102 と同じ。2026-10-22 ユーザー確認） ===")
scenario({
    name: "sj14-19-no-spirit",
    start: { me: { hand: [MAGIC19] }, opp: { spirits: [{ card: B5, rested: true }] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
})

const atk27 = { phase: "attack" as const, me: { hand: [RED_BRAVE], ultimates: [{ card: U27, cores: 3 }] } }

const VAN = "BS01-002"
const ULT27 = "アルティメット・シャイニングドラゴン"
const attack27 = (t: { act: (s: "me" | "opp", a: never) => void; id: (l: string) => string }) => t.act("me", { type: "attack", instanceId: t.id(ULT27) } as never)

console.log("=== 27-2 動く：ヒットしてBP5000以下の相手スピリットを破壊し、手札の赤のブレイヴを召喚する ===")
scenario({
    name: "sj14-27-low",
    start: { ...atk27, opp: { deck: top(B5), spirits: [{ card: VAN }] } },
    steps(t) { attack27(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5, VAN)}`, "相手.ロクケラトプス.場所: フィールド → なし", "自分.アルティメット・シャイニングドラゴン.疲労: false → true", "自分.剣鎧竜バスター・ドラゴン.BP: なし → 4000", "自分.剣鎧竜バスター・ドラゴン.Lv: なし → 1", "自分.剣鎧竜バスター・ドラゴン.コア: なし → 1", "自分.剣鎧竜バスター・ドラゴン.場所: なし → フィールド", "自分.剣鎧竜バスター・ドラゴン.疲労: なし → false", "自分.手札: 剣鎧竜バスター・ドラゴン → なし"],
    ignore: NOISE,
})

console.log("=== 27-2 動かない：手札に赤のブレイヴが無ければ破壊もしない（Q19940） ===")
scenario({
    name: "sj14-27-nobrave",
    start: { phase: "attack", me: { ultimates: [{ card: U27, cores: 3 }] }, opp: { deck: top(B5), spirits: [{ card: VAN }] } },
    steps(t) { attack27(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`, "自分.アルティメット・シャイニングドラゴン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 27-3 動く：Lv4 では上限が+10000。BP9000の相手スピリットも破壊できる ===")
scenario({
    name: "sj14-27-lv4-bp9",
    start: { ...atk27, opp: { deck: top(B5), spirits: [{ card: BP9 }] } },
    steps(t) { attack27(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5, BP9)}`, "相手.九千.場所: フィールド → なし", "自分.アルティメット・シャイニングドラゴン.疲労: false → true", "自分.剣鎧竜バスター・ドラゴン.BP: なし → 4000", "自分.剣鎧竜バスター・ドラゴン.Lv: なし → 1", "自分.剣鎧竜バスター・ドラゴン.コア: なし → 1", "自分.剣鎧竜バスター・ドラゴン.場所: なし → フィールド", "自分.剣鎧竜バスター・ドラゴン.疲労: なし → false", "自分.手札: 剣鎧竜バスター・ドラゴン → なし"],
    ignore: NOISE,
})

console.log("=== 27-3 動かない：Lv4 でもBP15000を超える相手スピリットは破壊できない ===")
scenario({
    name: "sj14-27-lv4-bp16",
    start: { ...atk27, opp: { deck: top(B5), spirits: [{ card: BP16 }] } },
    steps(t) { attack27(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`, "自分.アルティメット・シャイニングドラゴン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 27-3 動かない：Lv3 では +10000 が無く、BP9000は破壊できない ===")
scenario({
    name: "sj14-27-lv3-bp9",
    start: { phase: "attack", me: { hand: [RED_BRAVE], ultimates: [{ card: U27, cores: 1 }] }, opp: { deck: top(B5), spirits: [{ card: BP9 }] } },
    steps(t) { attack27(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`, "自分.アルティメット・シャイニングドラゴン.疲労: false → true"],
    ignore: NOISE,
})

const atk26 = (deckTop: string) => ({ phase: "attack" as const, me: { ultimates: [{ card: U26, cores: 1 }] }, opp: { deck: top(deckTop) } })
const ULT26 = "アルティメット・ベルペンタン"
const attack26 = (t: { act: (s: "me" | "opp", a: never) => void; id: (l: string) => string }) => t.act("me", { type: "attack", instanceId: t.id(ULT26) } as never)

console.log("=== 26-2 動く：コスト2の札でヒットし、2枚ドローする ===")
scenario({
    name: "sj14-26-draw",
    start: atk26(B2),
    steps(t) { attack26(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B2)}`, "自分.アルティメット・ベルペンタン.疲労: false → true", "自分.デッキ枚数: 40 → 38", `自分.手札: なし → ${nm("BS01-002", "BS01-002")}`],
})

console.log("=== 26-3 動く：コスト3の札でヒットし、ライフが1増える（ドローはしない） ===")
scenario({
    name: "sj14-26-life",
    start: atk26(B3),
    steps(t) { attack26(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3)}`, "自分.アルティメット・ベルペンタン.疲労: false → true", "自分.ライフ: 5 → 6"],
})

console.log("=== 26-4 動く：コスト5の札でヒットし、Lv3以下の相手スピリットはブロックできない ===")
scenario({
    name: "sj14-26-unblock",
    start: { ...atk26(B5), opp: { deck: top(B5), spirits: [{ card: B5 }] } },
    steps(t) {
        attack26(t)
        t.closeFlash()
        t.actRejected("opp", { type: "block", instanceId: t.id("戦闘獣バン・ファロー") })
    },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`, "自分.アルティメット・ベルペンタン.疲労: false → true"],
})

console.log("=== 26-4 動かない：コスト4の札ではブロックされないにならず、Lv3以下のスピリットがブロックできる ===")
scenario({
    name: "sj14-26-block-ok",
    start: { ...atk26(B5), opp: { deck: top("BS03-089"), spirits: [{ card: B5 }] } },
    steps(t) {
        attack26(t)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("戦闘獣バン・ファロー") })
    },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm("BS03-089")}`, "相手.戦闘獣バン・ファロー.疲労: false → true", "自分.アルティメット・ベルペンタン.疲労: false → true", "自分.ライフ: 5 → 6"],
})
const atk21 = (hand: string[]) => ({ phase: "attack" as const, interactive: true, me: { hand, ultimates: [{ card: "SJ14-21", cores: 3 }] }, opp: { deck: top(B5), spirits: [{ card: B5 }] } })
const battle21 = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]) => {
    t.act("me", { type: "attack", instanceId: t.id("アルティメット・ロード・ドラゴン") })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("戦闘獣バン・ファロー") })
    t.closeFlash()
    ans(t, yes)
}

console.log("=== 21-3 動く：ヒットしてバトル終了時に手札のバーストをセットし、相手のライフが1減る ===")
scenario({
    name: "sj14-21-set",
    start: atk21([MAGIC_BURST]),
    steps(t) { battle21(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5, B5)}`, "相手.ライフ: 5 → 4", "相手.戦闘獣バン・ファロー.場所: フィールド → なし", "自分.アルティメット・ロード・ドラゴン.疲労: false → true", "自分.バースト: なし → 退魔絶刀角", "自分.手札: 退魔絶刀角 → なし"],
    ignore: NOISE,
})

console.log("=== 21-3 動かない：手札にバースト効果を持つカードが無ければライフは減らない ===")
scenario({
    name: "sj14-21-nohand",
    start: atk21([]),
    steps(t) { battle21(t) },
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5, B5)}`, "相手.戦闘獣バン・ファロー.場所: フィールド → なし", "自分.アルティメット・ロード・ドラゴン.疲労: false → true"],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1198）")
