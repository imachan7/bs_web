// smoke パート1103（SD22 緑 005・006：処理順の表 SD22_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import { C005, C006, HEIKE, KEY, MISSILE, PENDO, R3, VAN, sokuScenes, verify, verifyParts, verifySD22 } from "./sd22green"

console.log("=== 前提: カードの機械確認 ===")
verifySD22()
verifyParts()

// ---- 005 ----
const N5 = "ヴァルト・イエーガー"
console.log("=== 005-1 フラッシュ【神速】 ===")
sokuScenes(C005, N5, 4, { bp: 3000 })
const born5 = [`自分.手札: ${N5} → なし`, `自分.${N5}.場所: なし → フィールド`, `自分.${N5}.疲労: なし → false`, `自分.${N5}.コア: なし → 1`, `自分.${N5}.Lv: なし → 1`, `自分.${N5}.BP: なし → 3000`]
console.log("=== 005-2 動く：相手のアタックステップの【神速】召喚で、ボイドからリザーブにコア1個（5 − コスト4 − 置く1 ＋ 1 ＝ 1） ===")
scenario({
    name: "sd22-005-opp-attack",
    start: { turn: "opp", phase: "attack", me: { hand: [C005], reserve: 5 }, opp: { spirits: [{ card: R3, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    },
    expect: [...born5, "自分.リザーブ: 5 → 1", "相手.攻撃役.疲労: false → true"],
    ignore: /トラッシュのコア|^相手\.リザーブ$/,
})
console.log("=== 005-2 動く：自分のアタックステップ（自分のアタック中のフラッシュ）でも ===")
scenario({
    name: "sd22-005-own-attack",
    start: { phase: "attack", me: { hand: [C005], reserve: 5, spirits: [{ card: VAN, label: "攻撃役" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    },
    expect: [...born5, "自分.リザーブ: 5 → 1", "自分.攻撃役.疲労: false → true"],
    ignore: /トラッシュのコア/,
})
console.log("=== 005-2 動かない：自分のメインステップで通常召喚したら増えない（10 − 4 − 1 ＝ 5） ===")
scenario({
    name: "sd22-005-main",
    start: { me: { hand: [C005] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [...born5, "自分.リザーブ: 10 → 5"],
    ignore: /トラッシュのコア/,
})

// ---- 006：色とシンボルの追加。軽減の数（リザーブの減り）で見る ----
const N6 = "ムゲンドラゴン"
// 手札の card を召喚したときのリザーブ（10 から、軽減後のコスト＋置く1個ぶん減る）
const reserveAfter = (name: string, ownCores: number, hand: string, left: number, label: string): void => {
    const key = name === N6 ? `${name}#2` : name // 同名が場にいると写像のラベルに #2 が付く
    scenario({
        name: `sd22-006-${label}`,
        start: { me: { hand: [hand], spirits: ownCores > 0 ? [{ card: C006, cores: ownCores }] : [] } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0 })
        },
        expect: [`自分.リザーブ: 10 → ${left}`, `自分.手札: ${name} → なし`, `自分.${key}.場所: なし → フィールド`],
        ignore: new RegExp(`トラッシュのコア|^自分\\.${key}\\.(疲労|コア|Lv|BP)$`),
    })
}
console.log("=== 006-1 動く：Lv1 は紫として数える（紫のコスト1が軽減されて 10 → 9） ===")
reserveAfter("キーリザード", 1, KEY, 9, "lv1-purple")
console.log("=== 006-1 動かない：Lv2 では紫でない（10 → 8）。手札のムゲンドラゴンには効かない（場に出ていないので 10 → 8） ===")
reserveAfter("キーリザード", 2, KEY, 8, "lv2-no-purple")
reserveAfter("キーリザード", 0, KEY, 8, "not-on-field")
console.log("=== 006-1 動かない：1つのシンボルで緑と紫を同時には軽減できない（緑緑紫紫の手札の2体目は 4 − 1 ＋ 1 個置く ＝ 10 → 6） ===")
reserveAfter(N6, 1, C006, 6, "no-double")
console.log("=== 006-2 動く：Lv2 は赤としても数える（赤のコスト1が 10 → 9） ===")
reserveAfter("ロクケラトプス", 2, VAN, 9, "lv2-red")
console.log("=== 006-2 動かない：Lv1 では赤でない（10 → 8）。Lv2 でも1シンボルで緑と赤は同時に軽減できない（赤赤緑のコスト3は 3 − 1 ＋ 1 ＝ 10 → 7） ===")
reserveAfter("ロクケラトプス", 1, VAN, 8, "lv1-no-red")
scenario({
    name: "sd22-006-lv2-no-double",
    start: { me: { hand: [PENDO], spirits: [{ card: C006, cores: 2 }] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.リザーブ: 10 → 7", "自分.手札: 羽竜ペドペンナー → なし", "自分.羽竜ペドペンナー.場所: なし → フィールド"],
    ignore: /トラッシュのコア|^自分\.羽竜ペドペンナー\.(疲労|コア|Lv|BP)$|^相手\./,
})
console.log("=== 006-3 動く：Lv3 は白としても数える（白のコスト1が 10 → 9） ===")
reserveAfter("ミサイルモービル", 3, MISSILE, 9, "lv3-white")
console.log("=== 006-3 動かない：Lv2 では白でない（10 → 8）。Lv3 でも緑白のコスト4は 4 − 1 ＋ 1 ＝ 10 → 6 ===")
reserveAfter("ミサイルモービル", 2, MISSILE, 8, "lv2-no-white")
scenario({
    name: "sd22-006-lv3-no-double",
    start: { me: { hand: [HEIKE], spirits: [{ card: C006, cores: 3 }] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.リザーブ: 10 → 6", "自分.手札: 最強武者グリーン・タウロス → なし", "自分.最強武者グリーン・タウロス.場所: なし → フィールド"],
    ignore: /トラッシュのコア|^自分\.最強武者グリーン・タウロス\.(疲労|コア|Lv|BP)$|^相手\./,
})
console.log("=== 006 動く：シンボルは1つのまま（Lv1 でアタックされてもライフは1減る） ===")
scenario({
    name: "sd22-006-one-symbol",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C006, cores: 1 }] }, opp: { spirits: [{ card: VAN, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: ["自分.ライフ: 5 → 4", "相手.攻撃役.疲労: false → true"],
    ignore: /リザーブ|トラッシュのコア/,
})
console.log("すべてのチェックに合格しました 🎉（part1103）")
