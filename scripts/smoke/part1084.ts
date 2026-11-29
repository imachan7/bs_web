// smoke パート1084（SD24 青 011・012 ネクサス：処理順の表 SD24_PLAN_blue.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert, effectiveBp, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import { ans, B0, B1, NEXUS, NOISE, R0, liveId, nm, verify, yes } from "./sd24blue"

const C011 = "SD24-011"
const C012 = "SD24-012"
const U008 = "SD24-008"
const DOUBLE = "BS16-053" // イルルヤンカッシュ（青・コスト6・シンボル2つ・Lv1 BP5000）
const NEXUS_EXT = "BS10-112" // ネクサスエクステンション（青マジック・コスト4・メイン：トラッシュのネクサスを無償配置→別の1枚を手札へ）
// 系統に闘神を持たないアルティメット（偽）
const NOTOJIN = "TEST-NOTOJIN-ULT"
CARD_DB.set(NOTOJIN, { ...getCard(U008), cardId: NOTOJIN, name: "非闘神U", family: ["次代"], effects: [] })

console.log("=== 前提: カードの機械確認 ===")
{
    verify(C011, "首都アレクサンドーラ", "nexus", 3, "blue")
    verify(C012, "ガルガンドの城門", "nexus", 4, "blue")
    verify(U008, "剣将スティオン", "ultimate", 5, "blue")
    verify(DOUBLE, "イルルヤンカッシュ", "spirit", 6, "blue")
    verify(NEXUS_EXT, "ネクサスエクステンション", "magic", 4, "blue")
    verify(B1, "槍兵のジェフリー", "spirit", 1, "blue")
    assert(getCard(B1).family.includes("闘神") && !getCard(B0).family.includes("闘神"), "B1だけ系統：闘神")
    assert(getCard(DOUBLE).symbol.length === 2, "DOUBLE はシンボル2つ")
}

// 配置→アタックステップへ→アルティメットでアタック→強襲の確認に答えて、このネクサス（唯一の候補）を疲労させる
const placeAndAttack = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0], attacker: string, recoverAnswer: boolean): void => {
    t.act("me", { type: "setNexus", handIndex: 0 })
    t.act("me", { type: "nextPhase" })
    t.act("me", { type: "attack", instanceId: t.id(attacker) })
    if (recoverAnswer) {
        ans(t, yes)
        ans(t, () => ({ type: "resolveChoice", instanceId: liveId(t, "首都アレクサンドーラ") }))
    }
}
const NEWNEXUS = /^自分\.首都アレクサンドーラ\.(コア|Lv)$|リザーブ|トラッシュのコア/

console.log("=== 011-1 動く：配置時、闘神のアルティメットにこのターンの間【強襲：1】を与え、アタック時に回復できる ===")
scenario({
    name: "sd24-011-grant",
    start: { interactive: true, me: { ultimates: [{ card: U008 }], hand: [C011] } },
    steps(t) {
        placeAndAttack(t, "剣将スティオン", true)
    },
    // アルティメットは疲労して回復するので行は出ない。このネクサスが疲労する
    expect: ["自分.手札: 首都アレクサンドーラ → なし", "自分.首都アレクサンドーラ.場所: なし → ネクサス", "自分.首都アレクサンドーラ.疲労: なし → true"],
    ignore: NEWNEXUS,
})

console.log("=== 011-1 動かない：系統「闘神」を持たないアルティメットには与えられない ===")
scenario({
    name: "sd24-011-no-tojin",
    start: { interactive: true, me: { ultimates: [{ card: NOTOJIN }], hand: [C011] } },
    steps(t) {
        placeAndAttack(t, "非闘神U", true)
    },
    expect: ["自分.手札: 首都アレクサンドーラ → なし", "自分.首都アレクサンドーラ.場所: なし → ネクサス", "自分.首都アレクサンドーラ.疲労: なし → false", "自分.非闘神U.疲労: false → true"],
    ignore: NEWNEXUS,
})

console.log("=== 011-1 動かない：スピリット（闘神のスピリットだけ）には与えられない ===")
scenario({
    name: "sd24-011-spirit-only",
    start: { interactive: true, me: { spirits: [{ card: B1 }], hand: [C011] } },
    steps(t) {
        placeAndAttack(t, "槍兵のジェフリー", true)
    },
    expect: ["自分.手札: 首都アレクサンドーラ → なし", "自分.首都アレクサンドーラ.場所: なし → ネクサス", "自分.首都アレクサンドーラ.疲労: なし → false", "自分.槍兵のジェフリー.疲労: false → true"],
    ignore: NEWNEXUS,
})

console.log("=== 011-1 動かない：確認を断れば回復しない ===")
scenario({
    name: "sd24-011-decline",
    start: { interactive: true, me: { ultimates: [{ card: U008 }], hand: [C011] } },
    steps(t) {
        placeAndAttack(t, "剣将スティオン", false)
        ans(t, { type: "resolveChoice" })
    },
    expect: ["自分.手札: 首都アレクサンドーラ → なし", "自分.首都アレクサンドーラ.場所: なし → ネクサス", "自分.首都アレクサンドーラ.疲労: なし → false", "自分.剣将スティオン.疲労: false → true"],
    ignore: NEWNEXUS,
})

console.log("=== 011-2 動く：Lv2、自分のアタックステップに闘神の自分のスピリット/アルティメットすべて BP+3000 ===")
scenario({
    name: "sd24-011-bp",
    start: {
        me: { nexuses: [{ card: C011, cores: 1 }], spirits: [{ card: B1 }, { card: B0 }], ultimates: [{ card: U008 }] },
        opp: { spirits: [{ card: B1 }] },
    },
    steps(t) {
        t.act("me", { type: "nextPhase" })
    },
    expect: ["自分.槍兵のジェフリー.BP: 2000 → 5000", "自分.剣将スティオン.BP: 9000 → 12000"],
})

console.log("=== 011-2 動かない：Lv1（コア0）では効かない ===")
scenario({
    name: "sd24-011-bp-lv1",
    start: { me: { nexuses: [{ card: C011, cores: 0 }], spirits: [{ card: B1 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        assert(effectiveBp(t.state, t.me, t.inst("槍兵のジェフリー")) === 2000, "Lv1 では BP2000のまま")
    },
    expect: [],
})

console.log("=== 011-2 動かない：メインステップでは+3000にならない ===")
scenario({
    name: "sd24-011-bp-main",
    start: { me: { nexuses: [{ card: C011, cores: 1 }], spirits: [{ card: B1 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        assert(effectiveBp(t.state, t.me, t.inst("槍兵のジェフリー")) === 2000, "メインステップでは BP2000")
        assert(effectiveBp(t.state, t.me, t.inst("剣将スティオン")) === 9000, "メインステップでは BP9000")
    },
    expect: [],
})

console.log("=== 012-1 動く：トラッシュにあるこのカードは効果を受けない（「トラッシュのネクサスを配置→手札へ」の対象にならない） ===")
scenario({
    name: "sd24-012-trash-immune",
    start: { me: { hand: [NEXUS_EXT], trash: [C012] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "main" })
    },
    expect: ["自分.手札: ネクサスエクステンション → なし", "自分.トラッシュ: ガルガンドの城門 → ガルガンドの城門、ネクサスエクステンション"],
    ignore: NOISE,
})

console.log("=== 012-1 動かない：ほかのネクサスは同じ効果を受ける（配置される。012 は受けない） ===")
scenario({
    name: "sd24-012-other-nexus",
    start: { me: { hand: [NEXUS_EXT], trash: [C012, NEXUS] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "main" })
    },
    expect: [
        "自分.手札: ネクサスエクステンション → なし",
        `自分.トラッシュ: ${nm(C012, NEXUS)} → ${nm(C012, NEXUS_EXT)}`,
        "自分.鎖縛の武舞台.場所: なし → ネクサス",
        "自分.鎖縛の武舞台.疲労: なし → false",
    ],
    ignore: /リザーブ|トラッシュのコア|^自分\.鎖縛の武舞台\.(コア|Lv)$/,
})

console.log("=== 012-2 動く：シンボル2つのスピリットのアタックで自分のライフは1しか減らない（相手のアタックでも） ===")
scenario({
    name: "sd24-012-own-attack",
    start: { phase: "attack", me: { nexuses: [{ card: C012, cores: 0 }], spirits: [{ card: DOUBLE }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("イルルヤンカッシュ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.イルルヤンカッシュ.疲労: false → true", "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
scenario({
    name: "sd24-012-opp-attack",
    start: { turn: "opp", phase: "attack", me: { nexuses: [{ card: C012, cores: 0 }] }, opp: { spirits: [{ card: DOUBLE }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("イルルヤンカッシュ") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["相手.イルルヤンカッシュ.疲労: false → true", "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})

console.log("=== 012-2 動かない：場にいなければ制限されない（シンボル2つで2減る） ===")
scenario({
    name: "sd24-012-no-nexus",
    start: { phase: "attack", me: { spirits: [{ card: DOUBLE }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("イルルヤンカッシュ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.イルルヤンカッシュ.疲労: false → true", "相手.ライフ: 5 → 3"],
    ignore: NOISE,
})

console.log("=== 012-2 動かない：ブロックされれば元から減らない ===")
scenario({
    name: "sd24-012-blocked",
    start: { phase: "attack", me: { nexuses: [{ card: C012, cores: 0 }], spirits: [{ card: DOUBLE }] }, opp: { spirits: [{ card: R0 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("イルルヤンカッシュ") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ゴラドン") })
        t.closeFlash()
    },
    expect: ["自分.イルルヤンカッシュ.疲労: false → true", "相手.ゴラドン.場所: フィールド → なし", "相手.トラッシュ: なし → ゴラドン"],
    ignore: NOISE,
})

// 012-3：効果の id は「カード番号-e3」（1つ目 trashImmunity・2つ目 lifeDamageResolve・3つ目のフラッシュの並びを想定）
const flash012 = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0], attacker: string): void => {
    t.act("me", { type: "attack", instanceId: t.id(attacker) })
    t.act("opp", { type: "pass" }) // アタック後のフラッシュは防御側から優先権を持つ。防御側が譲ってから攻撃側が使う
}

console.log("=== 012-3 動く：Lv2 のフラッシュでこのネクサスを破壊し、闘神のアルティメットをこのターン BP+5000 ===")
scenario({
    name: "sd24-012-flash",
    start: { phase: "attack", me: { nexuses: [{ card: C012, cores: 1 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        flash012(t, "剣将スティオン")
        t.act("me", { type: "activateAbility", instanceId: t.id("ガルガンドの城門"), effectId: "SD24-012-e3" })
    },
    expect: ["自分.剣将スティオン.疲労: false → true", "自分.剣将スティオン.BP: 9000 → 14000", "自分.ガルガンドの城門.場所: ネクサス → なし", "自分.トラッシュ: なし → ガルガンドの城門"],
    ignore: NOISE,
})

console.log("=== 012-3 動かない：Lv1（コア0）では起動できない ===")
scenario({
    name: "sd24-012-flash-lv1",
    start: { phase: "attack", me: { nexuses: [{ card: C012, cores: 0 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        flash012(t, "剣将スティオン")
        t.actRejected("me", { type: "activateAbility", instanceId: t.id("ガルガンドの城門"), effectId: "SD24-012-e3" })
    },
    expect: ["自分.剣将スティオン.疲労: false → true"],
})

console.log("=== 012-3 動かない：闘神のアルティメットがいなければ起動できず破壊されない（闘神でないアルティメットだけでも） ===")
scenario({
    name: "sd24-012-flash-no-target",
    start: { phase: "attack", me: { nexuses: [{ card: C012, cores: 1 }], ultimates: [{ card: NOTOJIN }] } },
    steps(t) {
        flash012(t, "非闘神U")
        t.actRejected("me", { type: "activateAbility", instanceId: t.id("ガルガンドの城門"), effectId: "SD24-012-e3" })
    },
    expect: ["自分.非闘神U.疲労: false → true"],
})

console.log("すべてのチェックに合格しました 🎉（part1084）")
