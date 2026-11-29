// smoke パート1086（SD24 CP14-02 ネオ・ケルベロード：処理順の表 SD24_PLAN_blue.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import { ans, B4, B5, VAN, nm, skip, verify, yes } from "./sd24blue"

const NEO = "CP14-02"
const C011 = "SD24-011"
const U008 = "SD24-008"

console.log("=== 前提: カードの機械確認 ===")
{
    verify(NEO, "ネオ・ケルベロード", "brave", 5, "blue")
    verify(U008, "剣将スティオン", "ultimate", 5, "blue")
    verify(C011, "首都アレクサンドーラ", "nexus", 3, "blue")
    verify(B5, "戦闘獣バン・ファロー", "spirit", 5, "blue")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
}

// 合体したスピリット（ホスト＝コスト5。ホスト Lv1 BP4000＋ブレイヴ BP5000＝BP9000）
const HOST = { card: B5, brave: { card: NEO } }
const ATK = "戦闘獣バン・ファロー"
const ULT3 = { card: U008, cores: 1 } // Lv3 BP9000

console.log("=== CP1402-1 合体条件：コスト5以上のスピリットに合体できる（アルティメットには合体できない） ===")
scenario({
    name: "cp1402-combine-ok",
    start: { me: { spirits: [{ card: B5 }], hand: [NEO] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id(ATK) } as never)
    },
    expect: ["自分.手札: ネオ・ケルベロード → なし", "自分.ネオ・ケルベロード.場所: なし → 合体"],
    ignore: /リザーブ|トラッシュのコア|BP$|Lv$|コア$|疲労$/,
})
scenario({
    name: "cp1402-combine-cost4",
    start: { me: { spirits: [{ card: B4 }], hand: [NEO] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id("ディープ・アーノルド") } as never)
    },
    expect: [],
})
scenario({
    name: "cp1402-combine-ultimate",
    start: { me: { ultimates: [ULT3], hand: [NEO] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0, braveTargetInstanceId: t.id("剣将スティオン") } as never)
    },
    expect: [],
})

console.log("=== CP1402-2 動く：合体アタック時、自分のアルティメットのBP（9000）を合体スピリットにBP+する ===")
scenario({
    name: "cp1402-bp-ok",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST], ultimates: [ULT3] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, skip) // 2つ目（回復）は断る
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true", "自分.戦闘獣バン・ファロー.BP: 9000 → 18000"],
})

console.log("=== CP1402-2 動く：指定したアルティメットのBPが変われば反映される（首都アレクサンドーラ Lv2 の+3000 で 12000） ===")
scenario({
    name: "cp1402-bp-follow",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST], ultimates: [ULT3], nexuses: [{ card: C011, cores: 1 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, skip) // 2つ目（回復）は断る
    },
    // 首都アレクサンドーラは闘神のアルティメットだけに+3000（ホストは系統「戦獣」なので対象外）。スティオン 9000→12000 を反映
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true", "自分.戦闘獣バン・ファロー.BP: 9000 → 21000"],
})

console.log("=== CP1402-2 動かない：自分のアルティメットがいなければ発揮できない ===")
scenario({
    name: "cp1402-bp-no-ult",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, skip) // 2つ目（回復）は断る
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true"],
})

console.log("=== CP1402-2 動かない：相手のアルティメットだけでは発揮できない ===")
scenario({
    name: "cp1402-bp-opp-ult",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST] }, opp: { ultimates: [ULT3] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, skip) // 2つ目（回復）は断る
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true"],
})

console.log("=== CP1402-2 動かない：確認を断れば+されない ===")
scenario({
    name: "cp1402-bp-decline",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST], ultimates: [ULT3] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, skip)
        ans(t, skip)
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true"],
})

console.log("=== CP1402-2 動かない：合体していない（ブレイヴ無し）スピリットのアタックでは発揮しない ===")
scenario({
    name: "cp1402-bp-not-combined",
    start: { phase: "attack", interactive: true, me: { spirits: [{ card: B5 }], ultimates: [ULT3] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true"],
})

console.log("=== CP1402-3 動く：アルティメットがいてデッキ7枚以上なら、アタック時に7枚破棄して回復する ===")
scenario({
    name: "cp1402-recover-ok",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST], ultimates: [ULT3] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes) // BP+
        ans(t, yes) // 7枚破棄して回復
    },
    // 回復するので疲労の行は出ない
    expect: ["自分.戦闘獣バン・ファロー.BP: 9000 → 18000", "自分.デッキ枚数: 40 → 33", `自分.トラッシュ: なし → ${nm(...Array.from({ length: 7 }, () => VAN))}`],
})

console.log("=== CP1402-3 動かない：デッキが6枚なら払えず回復しない ===")
scenario({
    name: "cp1402-recover-deck6",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST], ultimates: [ULT3], deck: Array.from({ length: 6 }, () => VAN) } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, yes)
    },
    expect: ["自分.戦闘獣バン・ファロー.BP: 9000 → 18000", "自分.戦闘獣バン・ファロー.疲労: false → true"],
})

console.log("=== CP1402-3 動かない：アルティメットがいなければ回復しない ===")
scenario({
    name: "cp1402-recover-no-ult",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, yes)
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true"],
})

console.log("=== CP1402-3 動かない：確認を断れば回復せず、デッキも破棄しない ===")
scenario({
    name: "cp1402-recover-decline",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST], ultimates: [ULT3] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, skip)
    },
    expect: ["自分.戦闘獣バン・ファロー.BP: 9000 → 18000", "自分.戦闘獣バン・ファロー.疲労: false → true"],
})

console.log("=== CP1402-3 動かない：ターンに1回（2回目のアタックでは回復できず、デッキも破棄しない） ===")
scenario({
    name: "cp1402-recover-once",
    start: { phase: "attack", interactive: true, me: { spirits: [HOST], ultimates: [ULT3] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, yes)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id(ATK) })
        ans(t, yes)
        ans(t, yes)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.戦闘獣バン・ファロー.疲労: false → true", "自分.デッキ枚数: 40 → 33", `自分.トラッシュ: なし → ${nm(...Array.from({ length: 7 }, () => VAN))}`, "相手.ライフ: 5 → 1"],
    ignore: /リザーブ|トラッシュのコア/,
})

console.log("すべてのチェックに合格しました 🎉（part1086）")
