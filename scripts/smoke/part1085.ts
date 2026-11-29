// smoke パート1085（SD24 青 013〜016 マジック：処理順の表 SD24_PLAN_blue.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import { ans, ARMOR, B0, B1, B2, B4, B5, B6, BRAVE3, NOISE, R0, R3, R4, nm, pickOption, skip, verify, yes } from "./sd24blue"

const C004 = "SD24-004"
const C013 = "SD24-013"
const C014 = "SD24-014"
const C015 = "SD24-015"
const C016 = "SD24-016"
const U008 = "SD24-008"
const U009 = "SD24-009"
const NEXUS = "BS06-089"
const GRIP = "BS01-030" // グリプ・ハンズ（紫・コスト3・『このスピリットの召喚時』デッキから1枚ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    verify(C013, "キングスコマンド", "magic", 4, "blue")
    verify(C014, "フラッドストリーム", "magic", 4, "blue")
    verify(C015, "マッスルウォール", "magic", 4, "blue")
    verify(C016, "スパークバースト", "magic", 5, "blue")
    verify(GRIP, "グリプ・ハンズ", "spirit", 3, "purple")
    verify(U009, "知将プトレマイオス", "ultimate", 6, "blue")
    verify(B2, "暴れトロル", "spirit", 2, "blue")
    verify(R0, "ゴラドン", "spirit", 0, "red")
    verify(B0, "戦闘獣ブルトップ", "spirit", 0, "blue")
    verify(BRAVE3, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
}

// ---- 013 ----
const oppSummonGrip = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => {
    t.act("opp", { type: "summon", handIndex: 0 })
}
// 3枚引いた後の「手札から1枚破棄」は手札の先頭（引いた3枚はどれも同じバニラ）で答える（card 型の待ちは cardIndex で答える）
const discardOne = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0]): void => {
    ans(t, () => ({ type: "resolveChoice", cardIndex: 0 }))
}
const BASE013 = { turn: "opp" as const, interactive: true }

console.log("=== 013-1・013-2 動く：相手のスピリットの召喚時の後に発動し、3枚引いて1枚破棄、コストを払ってフラッシュ効果（コスト4以上の相手はアタックできない） ===")
scenario({
    name: "sd24-013-all",
    start: { ...BASE013, me: { burst: C013 }, opp: { hand: [GRIP], spirits: [{ card: R4, cores: 2 }] } },
    steps(t) {
        oppSummonGrip(t)
        ans(t, yes) // バーストを発動する
        discardOne(t)
        ans(t, yes) // コストを支払ってフラッシュ効果を発揮する
        t.act("opp", { type: "nextPhase" })
        t.actRejected("opp", { type: "attack", instanceId: t.id("ワイアーム") })
    },
    expect: [
        "自分.バースト: キングスコマンド → なし",
        `自分.手札: なし → ${nm(VAN_(), VAN_())}`,
        "自分.デッキ枚数: 40 → 37",
        `自分.トラッシュ: なし → ${nm(VAN_(), C013)}`,
        "相手.手札: グリプ・ハンズ → ロクケラトプス",
        "相手.デッキ枚数: 40 → 39",
        "相手.グリプ・ハンズ.場所: なし → フィールド",
    ],
    ignore: /リザーブ|トラッシュのコア|^相手\.グリプ・ハンズ\.(疲労|コア|Lv|BP)$/,
})
function VAN_(): string {
    return "BS01-002"
}

console.log("=== 013-1 動かない：相手のアルティメットの『召喚時』では発動しない ===")
scenario({
    name: "sd24-013-ultimate",
    start: { ...BASE013, me: { burst: C013 }, opp: { hand: [U009], spirits: [{ card: B1 }] } },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
        ans(t, skip) // 009 の召喚時（オープンするか）は断る
    },
    expect: ["相手.手札: 知将プトレマイオス → なし", "相手.知将プトレマイオス.場所: なし → アルティメット"],
    ignore: /リザーブ|トラッシュのコア|^相手\.知将プトレマイオス\.(疲労|コア|Lv|BP)$/,
})

console.log("=== 013-1 動かない：コストを払えない（リザーブ3）なら013-2 は発揮されないがバースト自体は発動する ===")
scenario({
    name: "sd24-013-cannot-pay",
    start: { ...BASE013, me: { burst: C013, reserve: 3 }, opp: { hand: [GRIP], spirits: [{ card: R4, cores: 2 }] } },
    steps(t) {
        oppSummonGrip(t)
        ans(t, yes)
        discardOne(t)
        ans(t, yes)
        t.act("opp", { type: "nextPhase" })
        t.act("opp", { type: "attack", instanceId: t.id("ワイアーム") })
    },
    expect: [
        "自分.バースト: キングスコマンド → なし",
        `自分.手札: なし → ${nm(VAN_(), VAN_())}`,
        "自分.デッキ枚数: 40 → 37",
        `自分.トラッシュ: なし → ${nm(VAN_(), C013)}`,
        "相手.手札: グリプ・ハンズ → ロクケラトプス",
        "相手.デッキ枚数: 40 → 39",
        "相手.グリプ・ハンズ.場所: なし → フィールド",
        "相手.ワイアーム.疲労: false → true",
    ],
    ignore: /リザーブ|トラッシュのコア|^相手\.グリプ・ハンズ\.(疲労|コア|Lv|BP)$/,
})

console.log("=== 013-1 動かない：コストを払う確認を断っても013-2 は発揮されない ===")
scenario({
    name: "sd24-013-decline-pay",
    start: { ...BASE013, me: { burst: C013 }, opp: { hand: [GRIP], spirits: [{ card: R4, cores: 2 }] } },
    steps(t) {
        oppSummonGrip(t)
        ans(t, yes)
        discardOne(t)
        ans(t, skip)
        t.act("opp", { type: "nextPhase" })
        t.act("opp", { type: "attack", instanceId: t.id("ワイアーム") })
    },
    expect: [
        "自分.バースト: キングスコマンド → なし",
        `自分.手札: なし → ${nm(VAN_(), VAN_())}`,
        "自分.デッキ枚数: 40 → 37",
        `自分.トラッシュ: なし → ${nm(VAN_(), C013)}`,
        "相手.手札: グリプ・ハンズ → ロクケラトプス",
        "相手.デッキ枚数: 40 → 39",
        "相手.グリプ・ハンズ.場所: なし → フィールド",
        "相手.ワイアーム.疲労: false → true",
    ],
    ignore: /リザーブ|トラッシュのコア|^相手\.グリプ・ハンズ\.(疲労|コア|Lv|BP)$/,
})

console.log("=== 013-2 動く：相手のアタックステップ中のフラッシュで使い、コスト4のスピリットはアタックできず、コスト3・アルティメットは止まらない ===")
scenario({
    name: "sd24-013-flash",
    start: { turn: "opp", phase: "attack", me: { hand: [C013] }, opp: { spirits: [{ card: R4, cores: 2 }, { card: R3 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        // フラッシュはバトル中にしか使えないので、まず相手のコスト3（メタルバーン）のアタック中に使う
        t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        t.actRejected("opp", { type: "attack", instanceId: t.id("ワイアーム") })
        t.act("opp", { type: "attack", instanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.手札: キングスコマンド → なし", "自分.トラッシュ: なし → キングスコマンド", "自分.ライフ: 5 → 4", "相手.メタルバーン.疲労: false → true", "相手.剣将スティオン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 013-2 動く：コスト4以上の相手のスピリットがいなくても使用できる ===")
scenario({
    name: "sd24-013-flash-no-target",
    start: { turn: "opp", phase: "attack", me: { hand: [C013] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") }) // フラッシュはバトル中にしか使えない
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.手札: キングスコマンド → なし", "自分.トラッシュ: なし → キングスコマンド", "自分.ライフ: 5 → 4", "相手.メタルバーン.疲労: false → true"],
    ignore: NOISE,
})

// ---- 014 ----
const BURST014 = { turn: "opp" as const, phase: "attack" as const, interactive: true }
const oppAttackTakeLife = (t: Parameters<Parameters<typeof scenario>[0]["steps"]>[0], attacker: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id(attacker) })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}

console.log("=== 014-1 動く：ライフ減少後、コスト合計5まで（3＋2＋0＋0）の相手のスピリット4体を同時に破壊する ===")
scenario({
    name: "sd24-014-all",
    start: { ...BURST014, me: { burst: C014 }, opp: { spirits: [{ card: R3 }, { card: B2 }, { card: R0 }, { card: B0 }] } },
    steps(t) {
        oppAttackTakeLife(t, "メタルバーン")
        ans(t, yes)
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("メタルバーン") }))
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("暴れトロル") }))
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("ゴラドン") }))
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("戦闘獣ブルトップ") }))
        ans(t, skip) // 選び終える
        ans(t, skip) // 続けてコストを払うかは断る
    },
    expect: [
        "自分.ライフ: 5 → 4",
        "自分.バースト: フラッドストリーム → なし",
        `自分.トラッシュ: なし → ${nm(C014)}`,
        `相手.トラッシュ: なし → ${nm(R3, B2, R0, B0)}`,
        "相手.メタルバーン.場所: フィールド → なし",
        "相手.暴れトロル.場所: フィールド → なし",
        "相手.ゴラドン.場所: フィールド → なし",
        "相手.戦闘獣ブルトップ.場所: フィールド → なし",
    ],
    ignore: NOISE,
})

console.log("=== 014-1 動く：コスト5のスピリット1体だけを選んで破壊する（3と5の合計8は選べない。選ぶのは自分） ===")
scenario({
    name: "sd24-014-one",
    start: { ...BURST014, me: { burst: C014 }, opp: { spirits: [{ card: R3 }, { card: B5 }] } },
    steps(t) {
        oppAttackTakeLife(t, "メタルバーン")
        ans(t, yes)
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("戦闘獣バン・ファロー") }))
        ans(t, skip) // 選び終える
        ans(t, skip) // 続けてコストを払うかは断る
    },
    expect: [
        "自分.ライフ: 5 → 4",
        "自分.バースト: フラッドストリーム → なし",
        `自分.トラッシュ: なし → ${nm(C014)}`,
        `相手.トラッシュ: なし → ${nm(B5)}`,
        "相手.戦闘獣バン・ファロー.場所: フィールド → なし",
        "相手.メタルバーン.疲労: false → true",
    ],
    ignore: NOISE,
})

console.log("=== 014-1 動く：「好きなだけ」なので1体も選ばずに終えてもよい ===")
scenario({
    name: "sd24-014-none",
    start: { ...BURST014, me: { burst: C014 }, opp: { spirits: [{ card: R3 }, { card: B2 }] } },
    steps(t) {
        oppAttackTakeLife(t, "メタルバーン")
        ans(t, yes)
        ans(t, skip) // 0体を選んで終える
        ans(t, skip) // 続けてコストを払うかは断る
    },
    expect: ["自分.ライフ: 5 → 4", "自分.バースト: フラッドストリーム → なし", `自分.トラッシュ: なし → ${nm(C014)}`, "相手.メタルバーン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-1 動かない：コスト6の相手のスピリットしかいなければ不発 ===")
scenario({
    name: "sd24-014-cost6",
    start: { ...BURST014, me: { burst: C014 }, opp: { spirits: [{ card: B6 }] } },
    steps(t) {
        oppAttackTakeLife(t, "ミスリル・ゴレム")
        ans(t, yes)
        ans(t, skip)
    },
    expect: ["自分.ライフ: 5 → 4", "自分.バースト: フラッドストリーム → なし", `自分.トラッシュ: なし → ${nm(C014)}`, "相手.ミスリル・ゴレム.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-1 動かない：相手のアルティメットだけなら不発（アルティメットは選べない） ===")
scenario({
    name: "sd24-014-ult-only",
    start: { ...BURST014, me: { burst: C014 }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        oppAttackTakeLife(t, "剣将スティオン")
        ans(t, yes)
        ans(t, skip)
    },
    expect: ["自分.ライフ: 5 → 4", "自分.バースト: フラッドストリーム → なし", `自分.トラッシュ: なし → ${nm(C014)}`, "相手.剣将スティオン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 014-2・014-3 動く：破壊の後でコストを払ってフラッシュ効果（スピリット/アルティメット1体 BP+4000）を発揮する ===")
scenario({
    name: "sd24-014-thenpay",
    start: { ...BURST014, me: { burst: C014, spirits: [{ card: B1 }] }, opp: { spirits: [{ card: R3 }, { card: B2 }] } },
    steps(t) {
        oppAttackTakeLife(t, "メタルバーン")
        ans(t, yes)
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("メタルバーン") }))
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("暴れトロル") }))
        ans(t, skip) // 選び終える
        ans(t, yes) // コストを払う
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("槍兵のジェフリー") }))
    },
    expect: [
        "自分.ライフ: 5 → 4",
        "自分.バースト: フラッドストリーム → なし",
        `自分.トラッシュ: なし → ${nm(C014)}`,
        `相手.トラッシュ: なし → ${nm(R3, B2)}`,
        "相手.メタルバーン.場所: フィールド → なし",
        "相手.暴れトロル.場所: フィールド → なし",
        "自分.槍兵のジェフリー.BP: 2000 → 6000",
    ],
    ignore: NOISE,
})

console.log("=== 014-2 動かない：コストを払えない（リザーブ3）なら発揮されない ===")
scenario({
    name: "sd24-014-cannot-pay",
    start: { ...BURST014, me: { burst: C014, reserve: 0, spirits: [{ card: B1, cores: 1 }] }, opp: { spirits: [{ card: R3 }, { card: B2 }] } },
    steps(t) {
        oppAttackTakeLife(t, "メタルバーン")
        ans(t, yes)
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("メタルバーン") }))
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("暴れトロル") }))
        ans(t, skip) // 選び終える
        ans(t, yes)
    },
    expect: [
        "自分.ライフ: 5 → 4",
        "自分.バースト: フラッドストリーム → なし",
        `自分.トラッシュ: なし → ${nm(C014)}`,
        `相手.トラッシュ: なし → ${nm(R3, B2)}`,
        "相手.メタルバーン.場所: フィールド → なし",
        "相手.暴れトロル.場所: フィールド → なし",
    ],
    ignore: NOISE,
})

console.log("=== 014-3 動く：アタック中のフラッシュで相手のアルティメット1体を選んで BP+4000（自分・相手どちらも選べる） ===")
scenario({
    name: "sd24-014-flash",
    start: { phase: "attack", me: { hand: [C014], spirits: [{ card: B4 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ディープ・アーノルド") })
        t.act("opp", { type: "pass" }) // 防御側が先に譲る
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("剣将スティオン") })
    },
    expect: ["自分.ディープ・アーノルド.疲労: false → true", "自分.手札: フラッドストリーム → なし", "自分.トラッシュ: なし → フラッドストリーム", "相手.剣将スティオン.BP: 9000 → 13000"],
    ignore: NOISE,
})

console.log("=== 014-3 動かない：場にスピリットもアルティメットもいなければ使用できない ===")
scenario({
    name: "sd24-014-flash-no-target",
    start: { me: { hand: [C014] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
})

console.log("=== 014-3 動かない：【装甲：青】などで選べない対象しかいなければ使用できない ===")
scenario({
    name: "sd24-014-flash-armor-only",
    start: { me: { hand: [C014] }, opp: { spirits: [{ card: ARMOR }] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("機人ヴェルンド") })
    },
    expect: [],
})

// ---- 015 ----
const OPP015 = (card: string) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { hand: [C015] }, opp: { spirits: [{ card, cores: 2 }], nexuses: [{ card: NEXUS, cores: 0 }] } })

console.log("=== 015-1 動く（前者）：強襲で回復して攻める相手のスピリットのアタックでは自分のライフが減らない ===")
scenario({
    name: "sd24-015-prevent",
    start: { ...OPP015(C004), me: { hand: [C015] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("騎将フィロタス") })
        ans(t, yes) // 強襲：ネクサスを疲労させて回復する
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("鎖縛の武舞台") }))
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        pickOption(t, 0) // 前者：ライフは減らない
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.手札: マッスルウォール → なし", "自分.トラッシュ: なし → マッスルウォール", "相手.鎖縛の武舞台.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 015-1 動かない（前者）：疲労状態のままアタックしているスピリットには効かない（ライフは減る） ===")
scenario({
    name: "sd24-015-rested",
    start: { ...OPP015(R3), me: { hand: [C015] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        pickOption(t, 0)
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.手札: マッスルウォール → なし", "自分.トラッシュ: なし → マッスルウォール", "自分.ライフ: 5 → 4", "相手.メタルバーン.疲労: false → true"],
    ignore: NOISE,
})

console.log("=== 015-1 動く（後者）：コスト3以下の相手のスピリット1体を破壊する ===")
scenario({
    name: "sd24-015-destroy",
    start: { turn: "opp", phase: "attack", interactive: true, me: { hand: [C015] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        pickOption(t, 1) // 後者：コスト3以下の相手のスピリット1体を破壊する
    },
    expect: ["自分.手札: マッスルウォール → なし", "自分.トラッシュ: なし → マッスルウォール", "相手.メタルバーン.場所: フィールド → なし", "相手.トラッシュ: なし → メタルバーン"],
    ignore: NOISE,
})

console.log("=== 015-1 動く：相手にコスト3以下のスピリットがいなくても（前者があるので）使用できる／後者は選べない ===")
scenario({
    name: "sd24-015-cost4-only",
    start: { turn: "opp", phase: "attack", me: { hand: [C015] }, opp: { spirits: [{ card: R4, cores: 2 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("ワイアーム") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        pickOption(t, 1) // 後者は対象がいないので選べない（拒否される）か、不発
    },
    expect: ["自分.手札: マッスルウォール → なし", "自分.トラッシュ: なし → マッスルウォール", "相手.ワイアーム.疲労: false → true"],
    ignore: NOISE,
})

// ---- 016 ----
const BURST016 = { turn: "opp" as const, phase: "attack" as const, interactive: true }

console.log("=== 016-1 動く：相手のアルティメットのアタック後、このターンの間、自分のスピリットすべて BP+3000（自分のアルティメットは+されない） ===")
scenario({
    name: "sd24-016-burst",
    start: { ...BURST016, me: { burst: C016, spirits: [{ card: B1 }], ultimates: [{ card: U008 }] }, opp: { ultimates: [{ card: U009, cores: 1 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("知将プトレマイオス") })
        ans(t, yes) // アタック宣言の後、バーストを発動する
        ans(t, skip) // コストを払うかは断る
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "自分.ライフ: 5 → 4",
        "自分.バースト: スパークバースト → なし",
        `自分.トラッシュ: なし → ${nm(C016)}`,
        "自分.槍兵のジェフリー.BP: 2000 → 5000",
        "相手.知将プトレマイオス.疲労: false → true",
    ],
    ignore: NOISE,
})

console.log("=== 016-1 動かない：アタックが無ければ発動しない（バーストは残る） ===")
scenario({
    name: "sd24-016-no-attack",
    start: { turn: "opp", interactive: true, me: { burst: C016, spirits: [{ card: B1 }] }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.act("opp", { type: "nextPhase" })
    },
    expect: [],
})

const BRAVED = { card: B4, brave: { card: BRAVE3 } }

console.log("=== 016-2・016-3 動く：コストを払ってフラッシュ効果、相手の合体スピリットのブレイヴを0扱いにしてコスト合計5まで破壊（ホスト4＋ブレイヴ3） ===")
scenario({
    name: "sd24-016-thenpay",
    start: { ...BURST016, me: { burst: C016, spirits: [{ card: B1 }] }, opp: { spirits: [BRAVED] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("ディープ・アーノルド") })
        ans(t, skip) // 攻撃側（相手）の ディープ・アーノルド 自身のアタック時（BP3000以下の破壊）は選ばない。本題ではない
        ans(t, yes) // アタック宣言の後、バーストを発動する
        ans(t, yes) // コストを払う
        ans(t, () => ({ type: "resolveChoice", instanceId: t.id("ディープ・アーノルド") }))
        ans(t, skip) // 選び終える
        ans(t, skip) // 相手のブレイヴが「スピリット状態で残すか」を断られる（本題ではない）
        // アタッカーが破壊されバトルが無いので takeLife はしない（表の「ライフ 5→4」と食い違う。報告済み）
    },
    expect: ["自分.バースト: スパークバースト → なし", "自分.槍兵のジェフリー.BP: 2000 → 5000", "相手.ディープ・アーノルド.場所: フィールド → なし"],
    ignore: /リザーブ|トラッシュ|バスター・ドラゴン/,
})

console.log("=== 016-2 動かない：払えなければ発揮せずトラッシュへ（リザーブ4＜5） ===")
scenario({
    name: "sd24-016-cannot-pay",
    start: { ...BURST016, me: { burst: C016, reserve: 0, spirits: [{ card: B1, cores: 1 }] }, opp: { spirits: [BRAVED] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("ディープ・アーノルド") })
        ans(t, skip) // 攻撃側（相手）の ディープ・アーノルド 自身のアタック時（BP3000以下の破壊）は選ばない。本題ではない
        ans(t, yes) // アタック宣言の後、バーストを発動する
        ans(t, yes) // 払えない
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.ライフ: 5 → 4", "自分.バースト: スパークバースト → なし", "自分.槍兵のジェフリー.BP: 2000 → 5000", "相手.ディープ・アーノルド.疲労: false → true"],
    ignore: /リザーブ|トラッシュ|バスター・ドラゴン/,
})

console.log("=== 016-3 動く：フラッシュ（自分のターン）で使い、合体スピリットの合計9でも0扱いで合計5以下として破壊 ===")
scenario({
    name: "sd24-016-flash",
    start: { me: { hand: [C016] }, opp: { spirits: [{ card: B5, brave: { card: BRAVE3 } }] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.手札: スパークバースト → なし", "相手.戦闘獣バン・ファロー.場所: フィールド → なし"],
    ignore: /リザーブ|トラッシュ|バスター・ドラゴン/,
})

console.log("=== 016-3 動く：「好きなだけ」なので相手のスピリットが1体もいなくても使用でき、何も破壊しない ===")
scenario({
    name: "sd24-016-flash-no-spirit",
    start: { me: { hand: [C016] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.手札: スパークバースト → なし", "自分.トラッシュ: なし → スパークバースト"],
    ignore: NOISE,
})

console.log("=== 016-3 動かない：コスト6のスピリットしかいなければ破壊は起きない（使用はできる） ===")
scenario({
    name: "sd24-016-flash-cost6",
    start: { me: { hand: [C016] }, opp: { spirits: [{ card: B6 }] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.手札: スパークバースト → なし", "自分.トラッシュ: なし → スパークバースト"],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1085）")
