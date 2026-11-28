// smoke パート1081（SD24 青 005〜007：処理順の表 SD24_PLAN_blue.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert, effectiveBp, currentLevel } from "./helpers"
import { scenario } from "./scenario"
import { ans, B1, B4, B5, NEXUS, NOISE, R3, VAN, nm, top, verify, yes } from "./sd24blue"

const C005 = "SD24-005"
const C006 = "SD24-006"
const C007 = "SD24-007"
const U008 = "SD24-008"
const X01 = "SD24-X01"

console.log("=== 前提: カードの機械確認 ===")
{
    verify(C005, "戦馬ブケファロス", "spirit", 4, "blue")
    verify(C006, "勇将クラテロス", "spirit", 8, "blue")
    verify(C007, "ムゲンドラゴン・ノヴァ", "spirit", 5, "red")
    verify(U008, "剣将スティオン", "ultimate", 5, "blue")
    verify(X01, "アルティメット・アレクサンダー", "ultimate", 6, "blue")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
    verify(B5, "戦闘獣バン・ファロー", "spirit", 5, "blue")
}

// 召喚した個体のコア・Lv・BP・疲労は本題でないので外す
const SUMMONED = (name: string): RegExp => new RegExp(`リザーブ|^自分\\.${name}\\.(疲労|コア|Lv|BP)$`)

console.log("=== 005-1 動く：召喚して1枚引き、手札1枚を破棄する ===")
scenario({
    name: "sd24-005-draw-discard",
    start: { me: { hand: [C005, VAN] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [
        `自分.手札: ${nm(C005, VAN)} → ${nm(VAN)}`,
        "自分.戦馬ブケファロス.場所: なし → フィールド",
        "自分.デッキ枚数: 40 → 39",
        `自分.トラッシュ: なし → ${nm(VAN)}`,
    ],
    ignore: new RegExp(`${NOISE.source}|^自分\\.戦馬ブケファロス\\.(疲労|コア|Lv|BP)$`),
})

console.log("=== 005-1 動かない：デッキ0枚で引けなくても手札1枚は破棄する（負けない） ===")
scenario({
    name: "sd24-005-empty-deck",
    start: { me: { hand: [C005, VAN], deck: [] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${nm(C005, VAN)} → なし`, "自分.戦馬ブケファロス.場所: なし → フィールド", `自分.トラッシュ: なし → ${nm(VAN)}`],
    ignore: new RegExp(`${NOISE.source}|^自分\\.戦馬ブケファロス\\.(疲労|コア|Lv|BP)$`),
})

console.log("=== 005-1 動かない：デッキ0枚で手札も0枚なら破棄は起きない ===")
scenario({
    name: "sd24-005-empty-both",
    start: { me: { hand: [C005], deck: [] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${nm(C005)} → なし`, "自分.戦馬ブケファロス.場所: なし → フィールド"],
    ignore: new RegExp(`${NOISE.source}|^自分\\.戦馬ブケファロス\\.(疲労|コア|Lv|BP)$`),
})

console.log("=== 005-2 動く：自分のアルティメットがいる間、最高Lv（Lv3）として扱う ===")
scenario({
    name: "sd24-005-max-level",
    start: { me: { spirits: [{ card: C005, cores: 1 }], hand: [U008] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [
        "自分.戦馬ブケファロス.BP: 2000 → 6000",
        "自分.戦馬ブケファロス.Lv: 1 → 3",
        "自分.手札: 剣将スティオン → なし",
        "自分.剣将スティオン.場所: なし → アルティメット",
    ],
    ignore: /リザーブ|トラッシュのコア|^自分\.剣将スティオン\.(疲労|コア|Lv|BP)$/,
})

console.log("=== 005-2 動かない：アルティメットがいなければ元の Lv・BP のまま ===")
scenario({
    name: "sd24-005-no-ult",
    start: { me: { spirits: [{ card: C005, cores: 1 }] } },
    steps(t) {
        const inst = t.inst("戦馬ブケファロス")
        assert(currentLevel(inst).level === 1 && effectiveBp(t.state, t.me, inst) === 2000, "アルティメットがいなければ Lv1・BP2000")
    },
    expect: [],
})

console.log("=== 005-2 動かない：相手のアルティメットだけでは変わらない ===")
scenario({
    name: "sd24-005-opp-ult",
    start: { me: { spirits: [{ card: C005, cores: 1 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        const inst = t.inst("戦馬ブケファロス")
        assert(currentLevel(inst).level === 1 && effectiveBp(t.state, t.me, inst) === 2000, "相手のアルティメットだけなら Lv1・BP2000")
    },
    expect: [],
})

console.log("=== 005-2 動かない：コアが0個になれば最高Lvでも消滅する ===")
scenario({
    name: "sd24-005-vanish",
    start: { me: { spirits: [{ card: C005, cores: 1 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "moveCore", instanceId: t.id("戦馬ブケファロス"), direction: "remove", confirmDeplete: true })
        ans(t, yes)
    },
    expect: ["自分.戦馬ブケファロス.場所: フィールド → なし", "自分.トラッシュ: なし → 戦馬ブケファロス"],
    ignore: NOISE,
})

console.log("=== 006-1 動く：相手のスピリットのアタックでライフが減った後、バーストでコストを払わず召喚される ===")
scenario({
    name: "sd24-006-burst-spirit",
    start: { turn: "opp", phase: "attack", interactive: true, me: { reserve: 0, burst: C006 }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        ans(t, yes)
    },
    expect: ["自分.ライフ: 5 → 4", "自分.バースト: 勇将クラテロス → なし", "自分.勇将クラテロス.場所: なし → フィールド", "相手.メタルバーン.疲労: false → true"],
    ignore: SUMMONED("勇将クラテロス"),
})

console.log("=== 006-1 動く：相手のアルティメットのアタックでライフが減った後にも発動する ===")
scenario({
    name: "sd24-006-burst-ultimate",
    start: { turn: "opp", phase: "attack", interactive: true, me: { reserve: 0, burst: C006 }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("剣将スティオン") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        ans(t, yes)
    },
    expect: ["自分.ライフ: 5 → 4", "自分.バースト: 勇将クラテロス → なし", "自分.勇将クラテロス.場所: なし → フィールド", "相手.剣将スティオン.疲労: false → true"],
    ignore: SUMMONED("勇将クラテロス"),
})

console.log("=== 006-1 動かない：ライフが減っていなければ発動しない（ブロックして防いだ） ===")
scenario({
    name: "sd24-006-no-life-loss",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: B4 }], burst: C006 }, opp: { spirits: [{ card: R3 }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("メタルバーン") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("ディープ・アーノルド") })
        t.closeFlash()
    },
    expect: ["自分.ディープ・アーノルド.疲労: false → true", "相手.メタルバーン.場所: フィールド → なし", "相手.トラッシュ: なし → メタルバーン"],
    ignore: NOISE,
})

console.log("=== 006-2 動く：ネクサスを疲労させてアタック時に回復する ===")
scenario({
    name: "sd24-006-recover",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C006 }], nexuses: [{ card: NEXUS, cores: 0 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("勇将クラテロス") })
        ans(t, yes)
        ans(t, { type: "resolveChoice", instanceId: t.id("鎖縛の武舞台") })
    },
    expect: ["自分.鎖縛の武舞台.疲労: false → true"],
})

console.log("=== 006-2 動かない：ネクサスが無ければ回復できない ===")
scenario({
    name: "sd24-006-no-nexus",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: C006 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("勇将クラテロス") })
        ans(t, yes)
    },
    expect: ["自分.勇将クラテロス.疲労: false → true"],
})

console.log("=== 007-1 動く：赤の軽減シンボルを青としても使える（青シンボル2つで軽減2） ===")
scenario({
    name: "sd24-007-reduction",
    start: { me: { spirits: [{ card: B1 }, { card: B1, label: "青B" }], hand: [C007] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: ムゲンドラゴン・ノヴァ → なし", "自分.ムゲンドラゴン・ノヴァ.場所: なし → フィールド", "自分.トラッシュのコア: 0 → 3"],
    ignore: SUMMONED("ムゲンドラゴン・ノヴァ"),
})

console.log("=== 007-1 動かない：場に青シンボルが無ければ軽減されない ===")
scenario({
    name: "sd24-007-no-blue-field",
    start: { me: { hand: [C007] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: ムゲンドラゴン・ノヴァ → なし", "自分.ムゲンドラゴン・ノヴァ.場所: なし → フィールド", "自分.トラッシュのコア: 0 → 5"],
    ignore: SUMMONED("ムゲンドラゴン・ノヴァ"),
})

console.log("=== 007-1 動かない：手札のムゲンドラゴン・ノヴァのシンボルは他のカードの軽減に使えない ===")
scenario({
    name: "sd24-007-hand-no-symbol",
    start: { me: { hand: [C007, B5] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 1 })
    },
    expect: [`自分.手札: ${nm(C007, B5)} → ${nm(C007)}`, "自分.戦闘獣バン・ファロー.場所: なし → フィールド", "自分.トラッシュのコア: 0 → 5"],
    ignore: SUMMONED("戦闘獣バン・ファロー"),
})

console.log("=== 007-2 動く：場にいる間、青シンボルとして軽減に使える（シンボルは1つのまま＝軽減1） ===")
scenario({
    name: "sd24-007-symbol-color",
    start: { me: { spirits: [{ card: C007 }], hand: [B5] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: 戦闘獣バン・ファロー → なし", "自分.戦闘獣バン・ファロー.場所: なし → フィールド", "自分.トラッシュのコア: 0 → 4"],
    ignore: SUMMONED("戦闘獣バン・ファロー"),
})

console.log("=== 007-2 動かない：シンボルの数は増えない（アタックで減るライフは1） ===")
scenario({
    name: "sd24-007-symbol-count",
    start: { phase: "attack", me: { spirits: [{ card: C007 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムゲンドラゴン・ノヴァ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.ムゲンドラゴン・ノヴァ.疲労: false → true", "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

console.log("=== 007-3 動く：青のアルティメットを召喚するとき青シンボル2つが追加される ===")
scenario({
    name: "sd24-007-spirit-soul",
    start: { me: { spirits: [{ card: C007 }], hand: [X01] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    // 007-2 の青シンボル1つ＋追加の青2つ＝3つ。X01 の軽減シンボルは青3つなのでコスト6が3になる
    expect: ["自分.手札: アルティメット・アレクサンダー → なし", "自分.アルティメット・アレクサンダー.場所: なし → アルティメット", "自分.トラッシュのコア: 0 → 3"],
    ignore: SUMMONED("アルティメット・アレクサンダー"),
})

console.log("=== 007-3 動かない：スピリットの召喚には追加されない ===")
scenario({
    name: "sd24-007-spirit-no-add",
    start: { me: { spirits: [{ card: C007 }], hand: [B5] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.手札: 戦闘獣バン・ファロー → なし", "自分.戦闘獣バン・ファロー.場所: なし → フィールド", "自分.トラッシュのコア: 0 → 4"],
    ignore: SUMMONED("戦闘獣バン・ファロー"),
})

console.log("=== 007-3 動かない：手札にあるだけでは効かない（青スピリット1体のシンボルだけで軽減1） ===")
scenario({
    name: "sd24-007-in-hand",
    start: { me: { spirits: [{ card: B1 }], hand: [C007, X01] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 1 })
    },
    expect: [`自分.手札: ${nm(C007, X01)} → ${nm(C007)}`, "自分.アルティメット・アレクサンダー.場所: なし → アルティメット", "自分.トラッシュのコア: 0 → 5"],
    ignore: SUMMONED("アルティメット・アレクサンダー"),
})

console.log("=== 007-3 動かない：召喚条件を満たさないアルティメット（青スピリットがいない）は召喚できない ===")
scenario({
    name: "sd24-007-cond-unmet",
    start: { me: { spirits: [{ card: "BS01-001" }], hand: [X01] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})

console.log("=== 007-4 動く：Lv2 でアルティメットがいるとき、バトル時に1枚引き BP+4000 ===")
scenario({
    name: "sd24-007-battle",
    start: { phase: "attack", me: { spirits: [{ card: C007, cores: 2 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムゲンドラゴン・ノヴァ") })
    },
    expect: [`自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39", "自分.ムゲンドラゴン・ノヴァ.BP: 6000 → 10000", "自分.ムゲンドラゴン・ノヴァ.疲労: false → true"],
})

console.log("=== 007-4 動かない：アルティメットがいなければ引くだけで BP は変わらない ===")
scenario({
    name: "sd24-007-battle-no-ult",
    start: { phase: "attack", me: { spirits: [{ card: C007, cores: 2 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムゲンドラゴン・ノヴァ") })
    },
    expect: [`自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39", "自分.ムゲンドラゴン・ノヴァ.疲労: false → true"],
})

console.log("=== 007-4 動かない：相手のアルティメットだけでは BP+4000 にならない ===")
scenario({
    name: "sd24-007-battle-opp-ult",
    start: { phase: "attack", me: { spirits: [{ card: C007, cores: 2 }] }, opp: { ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムゲンドラゴン・ノヴァ") })
    },
    expect: [`自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39", "自分.ムゲンドラゴン・ノヴァ.疲労: false → true"],
})

console.log("=== 007-4 動かない：Lv1 では発揮しない ===")
scenario({
    name: "sd24-007-battle-lv1",
    start: { phase: "attack", me: { spirits: [{ card: C007, cores: 1 }], ultimates: [{ card: U008 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ムゲンドラゴン・ノヴァ") })
    },
    expect: ["自分.ムゲンドラゴン・ノヴァ.疲労: false → true"],
})

console.log("すべてのチェックに合格しました 🎉（part1081）")
