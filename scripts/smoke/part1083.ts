// smoke パート1083（SD24 青 010・X01 アルティメット：処理順の表 SD24_PLAN_blue.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instBaseCost } from "../../shared/rules/level"
import { scenario } from "./scenario"
import { ans, ARMOR, B0, B1, B3, B4, B5, B6, B7, BRAVE3, MAGIC_BURST, MAGIC_FLASH_DESTROY, NEXUS, NOISE, VAN, costSpiritConditionScenes, nm, top, verify } from "./sd24blue"

const U008 = "SD24-008"
const U010 = "SD24-010"
const C007 = "SD24-007"
const X01 = "SD24-X01"
const MAGIC6 = "BS14-094" // 天翔龍神覇（赤マジック・コスト6）

console.log("=== 前提: カードの機械確認 ===")
{
    verify(U010, "烈将アンティゴノス", "ultimate", 7, "blue")
    verify(X01, "アルティメット・アレクサンダー", "ultimate", 6, "blue")
    verify(U008, "剣将スティオン", "ultimate", 5, "blue")
    verify(C007, "ムゲンドラゴン・ノヴァ", "spirit", 5, "red")
    verify(BRAVE3, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
    verify(B7, "虎拳士タイガ", "spirit", 7, "blue")
    verify(MAGIC6, "天翔龍神覇", "magic", 6, "red")
    verify(MAGIC_FLASH_DESTROY, "フレイムサイクロン", "magic", 5, "red")
    assert(getCard(B1).family.includes("闘神"), "B1は系統：闘神")
    assert(getCard(X01).family.includes("闘神") && getCard(U010).family.includes("闘神"), "X01・010は系統：闘神")
}
// 【装甲：青】を持つコスト5のスピリット（偽。ARMOR の効果を借りる）
const ARMOR5 = "TEST-ARMOR5"
CARD_DB.set(ARMOR5, { ...getCard(B5), cardId: ARMOR5, name: "装甲5", colors: ["white"], effects: getCard(ARMOR).effects })

console.log("=== 010-1 召喚条件：コスト1以上のスピリット1体以上 ===")
costSpiritConditionScenes(U010, "烈将アンティゴノス", 7)

console.log("=== 010-2 動く：お互いの合体スピリットのブレイヴがコスト0扱い（相手の合体スピリット＝ホスト4＋ブレイヴ3 がコスト4） ===")
scenario({
    name: "sd24-010-cost-opp",
    start: { me: { ultimates: [{ card: U010 }] }, opp: { spirits: [{ card: B4, brave: { card: BRAVE3 } }] } },
    steps(t) {
        assert(instBaseCost(t.inst("ディープ・アーノルド")) === 4, "相手の合体スピリットのコストはホストだけの4")
    },
    expect: [],
})

console.log("=== 010-2 動く：自分の合体スピリットも同じ ===")
scenario({
    name: "sd24-010-cost-own",
    start: { me: { ultimates: [{ card: U010 }], spirits: [{ card: B4, brave: { card: BRAVE3 } }] } },
    steps(t) {
        assert(instBaseCost(t.inst("ディープ・アーノルド")) === 4, "自分の合体スピリットのコストもホストだけの4")
    },
    expect: [],
})

console.log("=== 010-2 動かない：このアルティメットがいなければ元のコスト（4＋3＝7） ===")
scenario({
    name: "sd24-010-cost-none",
    start: { opp: { spirits: [{ card: B4, brave: { card: BRAVE3 } }] } },
    steps(t) {
        assert(instBaseCost(t.inst("ディープ・アーノルド")) === 7, "アルティメットがいなければ合体スピリットのコストは7")
    },
    expect: [],
})

console.log("=== 010-2 動かない：合体していないスピリットとスピリット状態のブレイヴは変わらない ===")
scenario({
    name: "sd24-010-cost-unchanged",
    start: { me: { ultimates: [{ card: U010 }] }, opp: { spirits: [{ card: B5 }, { card: BRAVE3 }] } },
    steps(t) {
        assert(instBaseCost(t.inst("戦闘獣バン・ファロー")) === 5, "合体していないスピリットのコストは5のまま")
        assert(instBaseCost(t.inst("剣鎧竜バスター・ドラゴン")) === 3, "スピリット状態のブレイヴのコストは3のまま")
    },
    expect: [],
})

const atk010 = { phase: "attack" as const, me: { ultimates: [{ card: U010, cores: 2 }] } }

console.log("=== 010-3 動く：コスト6の札でヒット、コスト6以下の相手のスピリット1体を破壊する ===")
scenario({
    name: "sd24-010-hit",
    start: { ...atk010, opp: { deck: top(B5), spirits: [{ card: B6 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("烈将アンティゴノス") })
    },
    expect: ["自分.烈将アンティゴノス.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5, B6)}`, "相手.ミスリル・ゴレム.場所: フィールド → なし"],
    ignore: NOISE,
})

console.log("=== 010-3 動く：合体スピリット（合計は7を超えるが 010-2 で0扱い）がコスト6以下として対象になる ===")
scenario({
    name: "sd24-010-hit-combined",
    start: { ...atk010, opp: { deck: top(B5), spirits: [{ card: B5, brave: { card: BRAVE3 } }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("烈将アンティゴノス") })
    },
    expect: ["自分.烈将アンティゴノス.疲労: false → true", "相手.デッキ枚数: 40 → 39", "相手.戦闘獣バン・ファロー.場所: フィールド → なし"],
    ignore: /リザーブ|トラッシュ|バスター・ドラゴン/, // 破壊後のブレイヴの行き先は本題でない
})

console.log("=== 010-3 動かない：コスト7の札ではヒットしない ===")
scenario({
    name: "sd24-010-miss",
    start: { ...atk010, opp: { deck: top(B7), spirits: [{ card: B6 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("烈将アンティゴノス") })
    },
    expect: ["自分.烈将アンティゴノス.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B7)}`],
})

console.log("=== 010-3 動かない：相手のスピリットがコスト7以上なら不発 ===")
scenario({
    name: "sd24-010-cost7-target",
    start: { ...atk010, opp: { deck: top(B5), spirits: [{ card: B7 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("烈将アンティゴノス") })
    },
    expect: ["自分.烈将アンティゴノス.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`],
})

console.log("=== 010-3 動かない：相手のアルティメットは選べない ===")
scenario({
    name: "sd24-010-ult-target",
    start: { ...atk010, opp: { deck: top(B5), ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("烈将アンティゴノス") })
    },
    expect: ["自分.烈将アンティゴノス.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B5)}`],
})

console.log("=== 010-3 動かない：Lv3 では Uトリガーを行わない ===")
scenario({
    name: "sd24-010-lv3",
    start: { phase: "attack", me: { ultimates: [{ card: U010, cores: 1 }] }, opp: { deck: top(B5), spirits: [{ card: B6 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("烈将アンティゴノス") })
    },
    expect: ["自分.烈将アンティゴノス.疲労: false → true"],
})

console.log("=== X01-1 召喚条件：自分の青スピリット1体以上 ===")
scenario({
    name: "sd24-x01-cond-blue",
    start: { me: { spirits: [{ card: B1 }], hand: [X01], reserve: 5 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("槍兵のジェフリー"), count: 1 }] })
    },
    expect: ["自分.手札: アルティメット・アレクサンダー → なし", "自分.アルティメット・アレクサンダー.場所: なし → アルティメット", "自分.槍兵のジェフリー.場所: フィールド → なし", "自分.トラッシュ: なし → 槍兵のジェフリー"],
    ignore: /リザーブ|トラッシュのコア|^自分\.アルティメット・アレクサンダー\.(疲労|コア|Lv|BP)$/,
})
scenario({
    name: "sd24-x01-cond-multicolor",
    start: { me: { spirits: [{ card: C007 }], hand: [X01] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: アルティメット・アレクサンダー → なし", "自分.アルティメット・アレクサンダー.場所: なし → アルティメット"],
    ignore: /リザーブ|トラッシュのコア|^自分\.アルティメット・アレクサンダー\.(疲労|コア|Lv|BP)$/, // 多色（青を含む）のスピリットも青スピリットに数える
})
scenario({
    name: "sd24-x01-cond-red-only",
    start: { me: { spirits: [{ card: VAN }], hand: [X01] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
scenario({
    name: "sd24-x01-cond-nexus-only",
    start: { me: { nexuses: [{ card: NEXUS, cores: 0 }], hand: [X01] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
scenario({
    name: "sd24-x01-cond-ult-only",
    start: { me: { ultimates: [{ card: U008 }], hand: [X01] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})

const atkX = (cores: number) => ({ phase: "attack" as const, interactive: true, me: { ultimates: [{ card: X01, cores }] } })

console.log("=== X01-2 動く：コスト5の札でヒット、相手が自分で選んだコスト5以上のスピリット1体が破壊される ===")
scenario({
    name: "sd24-x01-hit-opp-chooses",
    start: { ...atkX(1), opp: { deck: top(B3), spirits: [{ card: B5, label: "コスト5" }, { card: B6, label: "コスト6" }, { card: B4, label: "コスト4" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
        assert(t.state.pendingChoice !== null && t.state.pendingChoice.pid === t.opp, "選ぶのは相手（破壊されるスピリットの持ち主）")
        ans(t, { type: "resolveChoice", instanceId: t.id("コスト6") })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3, B6)}`, "相手.コスト6.場所: フィールド → なし"],
    ignore: NOISE,
})

console.log("=== X01-2 動く：【装甲】はアルティメットの効果を防げない ===")
scenario({
    name: "sd24-x01-hit-armor",
    start: { ...atkX(1), opp: { deck: top(B3), spirits: [{ card: ARMOR5 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3, ARMOR5)}`, "相手.装甲5.場所: フィールド → なし"],
    ignore: NOISE,
})

console.log("=== X01-2 動かない：コスト6の札ではヒットしない ===")
scenario({
    name: "sd24-x01-miss",
    start: { ...atkX(1), opp: { deck: top(B6), spirits: [{ card: B5 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B6)}`],
})

console.log("=== X01-2 動かない：相手のスピリットがすべてコスト4以下なら不発 ===")
scenario({
    name: "sd24-x01-no-target",
    start: { ...atkX(1), opp: { deck: top(B3), spirits: [{ card: B4 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3)}`],
})

console.log("=== X01-2 動かない：相手のアルティメットだけなら不発 ===")
scenario({
    name: "sd24-x01-ult-only",
    start: { ...atkX(1), opp: { deck: top(B3), ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3)}`],
})

console.log("=== X01-3 動く：マジックカード（コスト5）でヒットすると、破壊と同時にこのアルティメットが回復する ===")
scenario({
    name: "sd24-x01-critical",
    start: { ...atkX(1), opp: { deck: top(MAGIC_BURST), spirits: [{ card: B5 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
    },
    // 回復するので疲労の行は出ない
    expect: ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(MAGIC_BURST, B5)}`, "相手.戦闘獣バン・ファロー.場所: フィールド → なし"],
    ignore: NOISE,
})

console.log("=== X01-3 動かない：スピリットカードでヒットしたときは回復しない ===")
scenario({
    name: "sd24-x01-no-critical-spirit",
    start: { ...atkX(1), opp: { deck: top(B3), spirits: [{ card: B5 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3, B5)}`, "相手.戦闘獣バン・ファロー.場所: フィールド → なし"],
    ignore: NOISE,
})

console.log("=== X01-3 動かない：コスト6のマジックはヒットしないので回復しない ===")
scenario({
    name: "sd24-x01-no-critical-miss",
    start: { ...atkX(1), opp: { deck: top(MAGIC6), spirits: [{ card: B5 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(MAGIC6)}`],
})

console.log("=== X01-3 動かない：ターンに1回（2回目のアタックでは回復しない） ===")
scenario({
    name: "sd24-x01-critical-once",
    start: { ...atkX(1), opp: { deck: top(MAGIC_BURST, MAGIC_BURST), spirits: [{ card: B5 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.アルティメット・アレクサンダー.疲労: false → true", "相手.デッキ枚数: 40 → 38", `相手.トラッシュ: なし → ${nm(MAGIC_BURST, MAGIC_BURST, B5)}`, "相手.戦闘獣バン・ファロー.場所: フィールド → なし", "相手.ライフ: 5 → 3"],
    ignore: NOISE,
})

// 相手が自分のアタックステップ中にフラッシュのマジックで、闘神の（または闘神でない）自分のスピリットを狙う
const flashAt = (xCores: number, hostCard: string, hostLabel: string, name: string, expect: string[]): void =>
    scenario({
        name,
        start: { phase: "attack", me: { ultimates: [{ card: X01, cores: xCores }], spirits: [{ card: hostCard }] }, opp: { hand: [MAGIC_FLASH_DESTROY] } },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("アルティメット・アレクサンダー") })
            if (expect.some(l => l.startsWith("相手.手札"))) t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(hostLabel) })
            else t.actRejected("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(hostLabel) })
        },
        expect,
        ignore: NOISE,
    })

console.log("=== X01-4 動く：Lv4 の自分のアタックステップ、闘神の自分のスピリットは相手のマジックの対象にならない ===")
flashAt(4, B1, "槍兵のジェフリー", "sd24-x01-immune-lv4", [
    "自分.アルティメット・アレクサンダー.疲労: false → true",
    "相手.デッキ枚数: 40 → 39",
    "相手.トラッシュ: なし → ロクケラトプス",
])

console.log("=== X01-4 動かない：Lv3 では相手のマジックを受ける ===")
flashAt(1, B1, "槍兵のジェフリー", "sd24-x01-immune-lv3", [
    "自分.アルティメット・アレクサンダー.疲労: false → true",
    "自分.槍兵のジェフリー.場所: フィールド → なし",
    "自分.トラッシュ: なし → 槍兵のジェフリー",
    "相手.手札: フレイムサイクロン → なし",
    "相手.デッキ枚数: 40 → 39",
    "相手.トラッシュ: なし → フレイムサイクロン、ロクケラトプス",
])

console.log("=== X01-4 動かない：系統「闘神」を持たないスピリットはマジックを受ける ===")
flashAt(4, B0, "戦闘獣ブルトップ", "sd24-x01-not-tojin", [
    "自分.アルティメット・アレクサンダー.疲労: false → true",
    "自分.戦闘獣ブルトップ.場所: フィールド → なし",
    "自分.トラッシュ: なし → 戦闘獣ブルトップ",
    "相手.手札: フレイムサイクロン → なし",
    "相手.デッキ枚数: 40 → 39",
    "相手.トラッシュ: なし → フレイムサイクロン、ロクケラトプス",
])

console.log("すべてのチェックに合格しました 🎉（part1083）")
