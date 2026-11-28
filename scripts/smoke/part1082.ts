// smoke パート1082（SD24 青 008〜009 アルティメット：処理順の表 SD24_PLAN_blue.md の「テスト」欄。期待値役が効果文だけから書いた）
import { getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import { ans, B1, B2, B3, B4, B5, B6, MAGIC_BURST, NOISE, R3, R4, VAN, costSpiritConditionScenes, nm, skip, top, verify, yes } from "./sd24blue"

const U008 = "SD24-008"
const U009 = "SD24-009"
const C006 = "SD24-006"

console.log("=== 前提: カードの機械確認 ===")
{
    verify(U008, "剣将スティオン", "ultimate", 5, "blue")
    verify(U009, "知将プトレマイオス", "ultimate", 6, "blue")
    verify(C006, "勇将クラテロス", "spirit", 8, "blue")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
    verify(B5, "戦闘獣バン・ファロー", "spirit", 5, "blue")
    verify(B6, "ミスリル・ゴレム", "spirit", 6, "blue")
    verify(MAGIC_BURST, "退魔絶刀角", "magic", 5, "blue")
}
// コスト2のアルティメット（偽。008-2 の「相手のアルティメットは低コストでもアタックできる」用）
const LOWU = "TEST-LOW-ULT"
CARD_DB.set(LOWU, { ...getCard(U008), cardId: LOWU, name: "低コストU", cost: 2, effects: [] })

console.log("=== 008-1 召喚条件：コスト1以上のスピリット1体以上 ===")
costSpiritConditionScenes(U008, "剣将スティオン", 5)

console.log("=== 008-2 動く：相手のアタックステップ、コスト3以下の相手のスピリットはアタックできない（コスト3） ===")
scenario({
    name: "sd24-008-cantattack3",
    start: { turn: "opp", phase: "attack", me: { ultimates: [{ card: U008 }] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.actRejected("opp", { type: "attack", instanceId: t.id("メタルバーン") })
    },
    expect: [],
})

console.log("=== 008-2 動かない：コスト4の相手のスピリットはアタックできる ===")
scenario({
    name: "sd24-008-attack4",
    start: { turn: "opp", phase: "attack", me: { ultimates: [{ card: U008 }] }, opp: { spirits: [{ card: R4, cores: 2 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("ワイアーム") })
    },
    expect: ["相手.ワイアーム.疲労: false → true"],
})

console.log("=== 008-2 動かない：相手のアルティメットは低コストでもアタックできる ===")
scenario({
    name: "sd24-008-ult-attack",
    start: { turn: "opp", phase: "attack", me: { ultimates: [{ card: U008 }] }, opp: { ultimates: [{ card: LOWU }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("低コストU") })
    },
    expect: ["相手.低コストU.疲労: false → true"],
})

console.log("=== 008-2 動かない：自分のアタックステップには関係しない（自分のコスト3のスピリットはアタックできる） ===")
scenario({
    name: "sd24-008-own-attack",
    start: { phase: "attack", me: { ultimates: [{ card: U008 }], spirits: [{ card: B3, cores: 2 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("人馬巨兵ダンストン") })
    },
    expect: ["自分.人馬巨兵ダンストン.疲労: false → true"],
})
console.log("=== 008-3 動く：Lv4 でコスト4の札を置いてヒットし、2枚引いて手札1枚を破棄する ===")
scenario({
    name: "sd24-008-hit",
    start: { phase: "attack", me: { ultimates: [{ card: U008, cores: 2 }] }, opp: { deck: top(B4) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("剣将スティオン") })
    },
    expect: [
        "自分.剣将スティオン.疲労: false → true",
        "相手.デッキ枚数: 40 → 39",
        `相手.トラッシュ: なし → ${nm(B4)}`,
        `自分.手札: なし → ${nm(VAN)}`,
        "自分.デッキ枚数: 40 → 38",
        `自分.トラッシュ: なし → ${nm(VAN)}`,
    ],
})

console.log("=== 008-3 動かない：コスト5の札ではヒットしない（同じコストはヒットしない） ===")
scenario({
    name: "sd24-008-miss",
    start: { phase: "attack", me: { ultimates: [{ card: U008, cores: 2 }] }, opp: { deck: top(B5) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.剣将スティオン.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`],
})

console.log("=== 008-3 動かない：Lv3 では Uトリガーを行わない ===")
scenario({
    name: "sd24-008-lv3",
    start: { phase: "attack", me: { ultimates: [{ card: U008, cores: 1 }] }, opp: { deck: top(B4) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.剣将スティオン.疲労: false → true"],
})

console.log("=== 008-3 動かない：相手のデッキが0枚なら何も置かずヒットしない ===")
scenario({
    name: "sd24-008-empty-opp-deck",
    start: { phase: "attack", me: { ultimates: [{ card: U008, cores: 2 }] }, opp: { deck: [] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.剣将スティオン.疲労: false → true"],
})

console.log("=== 008-3 動く：引けなくても手札1枚は破棄する（自分のデッキ0枚） ===")
scenario({
    name: "sd24-008-hit-empty-own-deck",
    start: { phase: "attack", me: { ultimates: [{ card: U008, cores: 2 }], deck: [], hand: [VAN] }, opp: { deck: top(B4) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("剣将スティオン") })
    },
    expect: [
        "自分.剣将スティオン.疲労: false → true",
        "相手.デッキ枚数: 40 → 39",
        `相手.トラッシュ: なし → ${nm(B4)}`,
        `自分.手札: ${nm(VAN)} → なし`,
        `自分.トラッシュ: なし → ${nm(VAN)}`,
    ],
})

console.log("=== 009-1 召喚条件：コスト1以上のスピリット1体以上 ===")
costSpiritConditionScenes(U009, "知将プトレマイオス", 6)

const summon009 = { me: { spirits: [{ card: B1 }], hand: [U009] } }
const ign009 = new RegExp(`${NOISE.source}|^自分\\.知将プトレマイオス\\.(疲労|コア|Lv|BP)$`)

console.log("=== 009-2 動く：相手のデッキ上3枚を公開し、1枚を選んで破棄し、残りをデッキの上に戻す ===")
scenario({
    name: "sd24-009-reveal",
    start: { interactive: true, ...{ me: summon009.me }, opp: { deck: top(B2, B3, B4) } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, yes)
        ans(t, { type: "resolveChoice", cardIndex: 1 }) // 破棄する1枚（2枚目＝B3）
        ans(t, { type: "resolveChoice", cardIndex: 0 }) // 戻す順
        ans(t, { type: "resolveChoice", cardIndex: 0 })
    },
    expect: ["自分.手札: 知将プトレマイオス → なし", "自分.知将プトレマイオス.場所: なし → アルティメット", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3)}`],
    ignore: ign009,
})

console.log("=== 009-2 動かない：確認を断ったら何も公開しない ===")
scenario({
    name: "sd24-009-decline",
    start: { interactive: true, me: summon009.me, opp: { deck: top(B2, B3, B4) } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, skip)
    },
    expect: ["自分.手札: 知将プトレマイオス → なし", "自分.知将プトレマイオス.場所: なし → アルティメット"],
    ignore: ign009,
})

console.log("=== 009-2 動かない：相手のデッキが0枚なら不発 ===")
scenario({
    name: "sd24-009-empty-deck",
    start: { interactive: true, me: summon009.me, opp: { deck: [] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, yes)
    },
    expect: ["自分.手札: 知将プトレマイオス → なし", "自分.知将プトレマイオス.場所: なし → アルティメット"],
    ignore: ign009,
})

console.log("=== 009-3 動く：コスト5の札でヒットし、相手のマジックのバーストを破棄して相手のライフのコア1個がリザーブへ ===")
scenario({
    name: "sd24-009-hit-magic-burst",
    start: { phase: "attack", me: { ultimates: [{ card: U009, cores: 3 }] }, opp: { deck: top(B5), burst: MAGIC_BURST } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("知将プトレマイオス") })
    },
    expect: [
        "自分.知将プトレマイオス.疲労: false → true",
        "相手.デッキ枚数: 40 → 39",
        `相手.トラッシュ: なし → ${nm(B5, MAGIC_BURST)}`,
        "相手.バースト: 退魔絶刀角 → なし",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})

console.log("=== 009-3 動かない：破棄したバーストがスピリットならライフのコアは動かない ===")
scenario({
    name: "sd24-009-hit-spirit-burst",
    start: { phase: "attack", me: { ultimates: [{ card: U009, cores: 3 }] }, opp: { deck: top(B5), burst: C006 } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("知将プトレマイオス") })
    },
    expect: [
        "自分.知将プトレマイオス.疲労: false → true",
        "相手.デッキ枚数: 40 → 39",
        `相手.トラッシュ: なし → ${nm(B5, C006)}`,
        "相手.バースト: 勇将クラテロス → なし",
    ],
})

console.log("=== 009-3 動かない：相手のバーストが無ければ何も起きない ===")
scenario({
    name: "sd24-009-hit-no-burst",
    start: { phase: "attack", me: { ultimates: [{ card: U009, cores: 3 }] }, opp: { deck: top(B5) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("知将プトレマイオス") })
    },
    expect: ["自分.知将プトレマイオス.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`],
})

console.log("=== 009-3 動かない：コスト6の札ではヒットしない（バーストは残る） ===")
scenario({
    name: "sd24-009-miss",
    start: { phase: "attack", me: { ultimates: [{ card: U009, cores: 3 }] }, opp: { deck: top(B6), burst: MAGIC_BURST } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("知将プトレマイオス") })
    },
    expect: ["自分.知将プトレマイオス.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B6)}`],
})

console.log("=== 009-3 動かない：Lv3 では Uトリガーを行わない ===")
scenario({
    name: "sd24-009-lv3",
    start: { phase: "attack", me: { ultimates: [{ card: U009, cores: 1 }] }, opp: { deck: top(B5), burst: MAGIC_BURST } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("知将プトレマイオス") })
    },
    expect: ["自分.知将プトレマイオス.疲労: false → true"],
})

console.log("すべてのチェックに合格しました 🎉（part1082）")
