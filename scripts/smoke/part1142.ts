// smoke パート1142（BS24 赤 R2：058-3 Uトリガーで置いた札のコスト、079-3 BP以下の指定アタック、085-1 竜人/星竜への召喚時シンボル、097-1 二択、CP14-X02R-3 ライフを減らしたとき）
import { scenario } from "./scenario"
import { assert, createGame, createInstance, effectiveCost, getCard, refreshLevelAsOverrides } from "./helpers"

const DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const SIEG = "CP14-X02R" // 魔龍帝アルティメット・ジークフリード（赤・アルティメット・コスト7）
const BRAVE_DEST = "BS24-097" // ブレイヴデストラクション（赤・マジック・コスト3）
const PTEL = "BS24-079" // プテルファイター（赤・ブレイヴ・コスト4）
const PRELUDE = "BS24-085" // 破滅への序曲（赤・ネクサス・コスト3）
const BATTLEFIELD = "BS24-086" // 燃え尽きた戦場（赤・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const METAL = "BS01-008" // メタルバーン（赤・コスト3・バニラ）
const MATAN = "BS10-028" // マタンゴル（緑・コスト5・BP6000・バニラ）
const JAD = "BS17-026" // ジャドバルジャー（緑・コスト?・BP7000）
const RYUMAN = "SD26-002" // リューマン・チャージャー（赤・竜人・コスト3）
const JIEND = "BS20-X01" // 滅龍帝ジエンド・ドラゴニス（赤・滅龍・コスト9）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DRAG).name === "アルティメット・ドラグサウルス" && getCard(DRAG).type === "ultimate" && getCard(DRAG).cost === 4, "DRAGはコスト4のアルティメット")
    assert(getCard(SIEG).name === "魔龍帝アルティメット・ジークフリード" && getCard(SIEG).cost === 7, "SIEGはコスト7のアルティメット")
    assert(getCard(BRAVE_DEST).name === "ブレイヴデストラクション" && getCard(BRAVE_DEST).cost === 3, "BRAVE_DESTはコスト3のマジック")
    assert(getCard(PTEL).name === "プテルファイター" && getCard(PTEL).type === "brave", "PTELはブレイヴ")
    assert(getCard(PRELUDE).cost === 3 && getCard(BATTLEFIELD).cost === 4, "PRELUDEはコスト3・BATTLEFIELDはコスト4のネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(MATAN).name === "マタンゴル" && getCard(MATAN).levels?.[0]?.bp === 6000, "MATANはBP6000")
    assert(getCard(JAD).name === "ジャドバルジャー" && getCard(JAD).levels?.[0]?.bp === 7000, "JADはBP7000")
    assert(getCard(RYUMAN).family?.includes("竜人") === true, "RYUMANは竜人")
    assert(getCard(JIEND).family?.includes("滅龍") === true && getCard(JIEND).cost === 9, "JIENDはコスト9の滅龍")
}

// 058-3：Uトリガーで置いた札のコスト1につき、BP10000以下の相手のスピリット1体を破壊する
scenario({
    name: "drag-uTrigger-cost-hit",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: DRAG, label: "ドラグサウルス", cores: 3 }] },
        opp: {
            deck: [PRELUDE, ...Array.from({ length: 39 }, () => VANILLA)],
            spirits: [
                { card: VANILLA, label: "ロク1" },
                { card: VANILLA, label: "ロク2" },
                { card: VANILLA, label: "ロク3" },
            ],
        },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ドラグサウルス") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.ドラグサウルス.疲労: false → true",
        "相手.ロク1.場所: フィールド → なし",
        "相手.ロク2.場所: フィールド → なし",
        "相手.ロク3.場所: フィールド → なし",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ロクケラトプス、ロクケラトプス、ロクケラトプス、破滅への序曲",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 14",
    ],
})

scenario({
    name: "drag-uTrigger-cost-miss",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: DRAG, label: "ドラグサウルス", cores: 3 }] },
        opp: { deck: [BATTLEFIELD, ...Array.from({ length: 39 }, () => VANILLA)], spirits: [{ card: VANILLA, label: "ロク1" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ドラグサウルス") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.ドラグサウルス.疲労: false → true",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → 燃え尽きた戦場",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})

// 097-1：二択。合体スピリットのブレイヴ1つを破壊する／BP3000以下の相手のスピリット1体を破壊する
scenario({
    name: "brave-dest-mode-brave",
    start: {
        phase: "main",
        me: { hand: [BRAVE_DEST] },
        opp: { spirits: [{ card: METAL, label: "合体ホスト", brave: { card: PTEL } }] },
    },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [
        "自分.手札: ブレイヴデストラクション → なし",
        "自分.トラッシュ: なし → ブレイヴデストラクション",
        "自分.トラッシュのコア: 0 → 3",
        "自分.リザーブ: 10 → 7",
        "相手.プテルファイター.場所: 合体 → なし",
        "相手.合体ホスト.BP: 7000 → 3000",
        "相手.トラッシュ: なし → プテルファイター",
    ],
})

scenario({
    name: "brave-dest-mode-empty",
    start: {
        phase: "main",
        interactive: true,
        me: { hand: [BRAVE_DEST] },
        opp: { spirits: [{ card: VANILLA, label: "ロク1" }] },
    },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        // 二択は対象がいなくても常に両方出る（2026-08-16 ユーザー確認・control.ts）
        const opts = t.state.pendingChoice?.options ?? []
        assert(opts.includes("相手の合体スピリットのブレイヴを破壊する"), "ブレイヴ側の選択肢が出る")
        assert(opts.includes("BP3000以下の相手のスピリットを破壊する"), "BP3000側の選択肢が出る")
        t.act("me", { type: "resolveChoice", option: "相手の合体スピリットのブレイヴを破壊する" })
    },
    expect: [
        "自分.手札: ブレイヴデストラクション → なし",
        "自分.トラッシュ: なし → ブレイヴデストラクション",
        "自分.トラッシュのコア: 0 → 3",
        "自分.リザーブ: 10 → 7",
    ],
})

// CP14-X02R-3：このアタックで相手のライフを減らしたとき、相手の合体スピリット1体を破壊する（1回）
scenario({
    name: "sieg-life-dealt-combined",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: SIEG, label: "魔龍帝", cores: 3 }] },
        opp: { spirits: [{ card: METAL, label: "合体ホスト", brave: { card: PTEL } }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("魔龍帝") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.魔龍帝.疲労: false → true",
        "相手.合体ホスト.場所: フィールド → なし",
        "相手.プテルファイター.場所: 合体 → フィールド",
        "相手.プテルファイター.コア: 0 → 1",
        "相手.プテルファイター.BP: なし → 2000",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → メタルバーン、ロクケラトプス",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})

scenario({
    name: "sieg-blocked-no-life-dealt",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: SIEG, label: "魔龍帝", cores: 3 }] },
        opp: {
            spirits: [
                { card: VANILLA, label: "ブロッカー" },
                { card: METAL, label: "合体ホスト", brave: { card: PTEL } },
            ],
        },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("魔龍帝") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [
        "自分.魔龍帝.疲労: false → true",
        "相手.ブロッカー.場所: フィールド → なし",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ロクケラトプス、ロクケラトプス",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 12",
    ],
})

// 079-3：BP6000以下の相手のスピリット1体を指定し、そのスピリットにアタックできる
scenario({
    name: "ptel-designate-max-bp",
    start: {
        phase: "attack",
        me: { spirits: [{ card: METAL, label: "合体アタッカー", cores: 3, brave: { card: PTEL } }] },
        opp: { spirits: [{ card: MATAN, label: "指定先" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("合体アタッカー"), targetSpiritInstanceId: t.id("指定先") })
        t.closeFlash()
    },
    expect: [
        "自分.合体アタッカー.疲労: false → true",
        "相手.指定先.場所: フィールド → なし",
        "相手.トラッシュ: なし → マタンゴル",
        "相手.リザーブ: 10 → 11",
    ],
})

scenario({
    name: "ptel-designate-over-max-bp",
    start: {
        phase: "attack",
        me: { spirits: [{ card: METAL, label: "合体アタッカー", cores: 3, brave: { card: PTEL } }] },
        opp: { spirits: [{ card: JAD, label: "指定先" }] },
    },
    steps(t) {
        t.actRejected("me", { type: "attack", instanceId: t.id("合体アタッカー"), targetSpiritInstanceId: t.id("指定先") })
    },
    expect: [],
})

// 085-1：滅龍のコスト7以上を召喚するとき、竜人/星竜の自分のスピリットすべてに赤シンボルを追加する
console.log("=== 085-1: 竜人/星竜すべてに赤シンボル（軽減計算） ===")
{
    const base = (spirits: string[]): number => {
        const s = createGame("prelude-" + spirits.join("-"), { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
        s.turn = 3
        s.turnPlayer = "p1"
        s.phase = "main"
        for (const c of spirits) s.players.p1.field.spirits.push(createInstance(c, s.turn - 1, 1))
        const without = effectiveCost(s, "p1", getCard(JIEND))
        s.players.p1.field.nexuses.push(createInstance(PRELUDE, s.turn - 1, 0))
        refreshLevelAsOverrides(s)
        return without - effectiveCost(s, "p1", getCard(JIEND))
    }
    // 竜人2体：ネクサス自身の赤シンボル1つに加えて、竜人2体ぶんが軽減に増える
    assert(base([RYUMAN, RYUMAN]) === 3, "竜人2体なら軽減が3つぶん増える（ネクサス1＋竜人2）")
    // 竜人でなければネクサス自身の赤シンボル1つだけ
    assert(base([VANILLA, VANILLA]) === 1, "竜人でなければネクサスの赤シンボル1つだけ")
}

console.log("すべてのチェックに合格しました 🎉（part1142）")
