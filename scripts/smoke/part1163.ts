// smoke パート1163（BS24白 W1・BS24-033/038/039：新しい部品の節と処理順が結果を変える節）
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"

const GROSSH = "BS24-033" // グロッシュリザード（白・コスト3）
const WYVERN = "BS24-039" // ワイバーンベリル（白・コスト8）
const TANK = "BS24-034" // 90式タンクモービル（白・コスト4・武装）
const EMBLA = "SD20-008" // アルティメットキャノン・ベル（白・コスト4・武装）
const FALCON = "KF-08" // マッハ・ツイスター（ブレイヴ・コスト4・合体条件コスト4以上）
const CYCLONE = "BS03-120" // フレイムサイクロン（赤・マジック・BP5000以下破壊）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GROSSH).name === "グロッシュリザード" && getCard(GROSSH).type === "spirit", "GROSSHはグロッシュリザード")
    assert(getCard(WYVERN).name === "ワイバーンベリル" && getCard(WYVERN).cost === 8, "WYVERNはコスト8")
    assert(getCard(EMBLA).name === "アルティメットキャノン・ベル" && getCard(EMBLA).type === "ultimate", "EMBLAはアルティメット")
    assert(getCard(FALCON).name === "マッハ・ツイスター" && getCard(FALCON).type === "brave", "FALCONはブレイヴ")
    assert(getCard(CYCLONE).name === "フレイムサイクロン" && getCard(CYCLONE).type === "magic", "CYCLONEはマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

// 033-1：回復状態で破壊されたとき、疲労状態でフィールドに残る（新しい部品 refreshedAtDestroy）
scenario({
    name: "bs24_033_refreshed_stays",
    start: {
        turn: "opp",
        phase: "main",
        me: { spirits: [{ card: GROSSH, cores: 1 }] },
        opp: { hand: [CYCLONE], reserve: 10 },
    },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, targetInstanceId: t.id("グロッシュリザード") })
    },
    expect: [
        "自分.グロッシュリザード.疲労: false → true",
        "相手.リザーブ: 10 → 5",
        "相手.トラッシュのコア: 0 → 5",
        "相手.手札: フレイムサイクロン → なし",
        "相手.トラッシュ: なし → フレイムサイクロン",
    ],
})

// 033-1 動かない：疲労状態で破壊されたら普通にトラッシュへ
scenario({
    name: "bs24_033_rested_destroyed",
    start: {
        turn: "opp",
        phase: "main",
        me: { spirits: [{ card: GROSSH, cores: 1, rested: true }] },
        opp: { hand: [CYCLONE], reserve: 10 },
    },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, targetInstanceId: t.id("グロッシュリザード") })
    },
    expect: [
        "自分.グロッシュリザード.場所: フィールド → なし",
        "自分.トラッシュ: なし → グロッシュリザード",
        "自分.リザーブ: 10 → 11",
        "相手.リザーブ: 10 → 5",
        "相手.トラッシュのコア: 0 → 5",
        "相手.手札: フレイムサイクロン → なし",
        "相手.トラッシュ: なし → フレイムサイクロン",
    ],
})

// 039-3：自分のアルティメットがアタックしたときこのスピリットは回復する（新しい出来事 ownUltimateAttacked）
scenario({
    name: "bs24_039_ultimate_attack_refresh",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: WYVERN, cores: 2, rested: true }], ultimates: [{ card: EMBLA, cores: 1 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメットキャノン・ベル") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.ワイバーンベリル.疲労: true → false",
        "自分.アルティメットキャノン・ベル.疲労: false → true",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})

// 039-3 動かない：スピリットのアタックでは回復しない
scenario({
    name: "bs24_039_spirit_attack_no_refresh",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: WYVERN, cores: 2, rested: true }, { card: VANILLA }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ロクケラトプス") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.ロクケラトプス.疲労: false → true",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})

// 039-2：相手の合体スピリットのブレイヴ1つをデッキの上に戻す（return deckTop の target:opponentBrave）
scenario({
    name: "bs24_039_brave_to_decktop",
    start: {
        turn: "me",
        phase: "main",
        me: { hand: [WYVERN], reserve: 10 },
        opp: { spirits: [{ card: TANK, cores: 1, brave: { card: FALCON } }] },
    },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [
        "自分.手札: ワイバーンベリル → なし",
        "自分.リザーブ: 10 → 1",
        "自分.トラッシュのコア: 0 → 8",
        "相手.90式タンクモービル.BP: 7000 → 4000",
        "自分.ワイバーンベリル.場所: なし → フィールド",
        "自分.ワイバーンベリル.疲労: なし → false",
        "自分.ワイバーンベリル.コア: なし → 1",
        "自分.ワイバーンベリル.Lv: なし → 1",
        "自分.ワイバーンベリル.BP: なし → 5000",
        "相手.マッハ・ツイスター.場所: 合体 → なし",
        "相手.デッキ枚数: 40 → 41",
    ],
})

// 039-2 動かない：スピリット状態のブレイヴは「合体スピリットのブレイヴ」に当たらない
scenario({
    name: "bs24_039_spirit_brave_not_returned",
    start: {
        turn: "me",
        phase: "main",
        me: { hand: [WYVERN], reserve: 10 },
        opp: { spirits: [{ card: FALCON, cores: 1 }] },
    },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [
        "自分.手札: ワイバーンベリル → なし",
        "自分.リザーブ: 10 → 1",
        "自分.トラッシュのコア: 0 → 8",
        "自分.ワイバーンベリル.場所: なし → フィールド",
        "自分.ワイバーンベリル.疲労: なし → false",
        "自分.ワイバーンベリル.コア: なし → 1",
        "自分.ワイバーンベリル.Lv: なし → 1",
        "自分.ワイバーンベリル.BP: なし → 5000",
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1163）")
