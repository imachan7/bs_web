// smoke パート1175（BS25 U04：004-2/037-2 の「かわりに」の排他（AuraCondition の not）・006-1 手札のバーストの条件無視発動（from:"hand"）・
// 006-2 このアタックの間の破壊時抑止（duration:"battle"）・X03-2 コア移動の lastPlacedCores・053-3 クリティカルヒットのブロック予約）
import { scenario } from "./scenario"
import { assert, createGame, createInstance, destroySpirit, effectiveBp, getCard, refreshLevelAsOverrides } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TIGER = "BS25-004" // リューマン・ティーガー（赤・竜人・コスト4・Lv2 BP3000）
const LIGHTNING = "BS25-006" // リューマン・ライトニング（赤・竜人・コスト5・Lv3 BP10000）
const MAIL = "BS25-037" // 生還者天使メイル（黄・天霊・コスト3・Lv1 BP2000）
const CALIBUS = "BS25-053" // アルティメット・エクス・キャリバス（赤・アルティメット・コスト7・Lv3 BP10000）
const ASURA = "BS25-X03" // アルティメット・ガイ・アスラ（赤・アルティメット・コスト8・Lv3 BP15000）
const DRAG = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・新生/爬獣・Lv3 BP6000）
const SOGEK = "BS14-091" // 双光気弾（赤・マジック・コスト3・バースト：ドロー2）
const PANSY = "BS21-037" // カメロンパン（黄・コスト2・破壊時に1枚ドロー）
const METAL = "BS01-008" // メタルバーン（赤・コスト3・Lv2 BP4000）
const JAD = "BS17-026" // ジャドバルジャー（緑・コスト5・Lv1 BP7000）
const BATTLEFIELD = "BS24-086" // 燃え尽きた戦場（赤・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TIGER).name === "リューマン・ティーガー" && getCard(TIGER).levels?.[1]?.bp === 3000, "TIGERはLv2 BP3000")
    assert(getCard(MAIL).name === "生還者天使メイル" && getCard(MAIL).family?.includes("天霊") === true, "MAILは天霊")
    assert(getCard(CALIBUS).type === "ultimate" && getCard(CALIBUS).levels?.[0]?.bp === 10000, "CALIBUSはLv3 BP10000のアルティメット")
    assert(getCard(ASURA).type === "ultimate" && getCard(ASURA).levels?.[0]?.bp === 15000, "ASURAはLv3 BP15000のアルティメット")
    assert(getCard(DRAG).type === "ultimate" && getCard(DRAG).family?.includes("竜人") === false, "DRAGは竜人でないアルティメット")
    assert(getCard(SOGEK).colors.includes("red") === true && getCard(SOGEK).effects.some((e) => e.kind === "burst") === true, "SOGEKは赤のバースト持ち")
    assert(getCard(PANSY).effects.some((e) => e.kind === "triggered" && e.trigger === "onDestroy") === true, "PANSYは破壊時にドローする")
    assert(getCard(METAL).levels?.[1]?.bp === 4000 && getCard(JAD).levels?.[0]?.bp === 7000, "METALはBP4000・JADはBP7000")
    assert(getCard(BATTLEFIELD).cost === 4, "BATTLEFIELDはコスト4")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = false
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 004-2 アルティメットがいる間は+5000に置き換わる（+3000とは重ならない） ===")
{
    const s = game("tiger-aura")
    const tiger = put(s, "p1", TIGER, 3) // Lv2・BP3000
    putUlt(s, "p1", DRAG, 1)
    assert(effectiveBp(s, "p1", tiger) === 8000, "ティーガーは+5000だけ（3000+5000、+3000とは重ならない）")
    assert(effectiveBp(s, "p1", s.players.p1.field.ultimates[0]!) === 6000, "竜人/星竜でないアルティメットには付かない")
    s.players.p1.field.ultimates.pop()
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", tiger) === 6000, "アルティメットが場を離れたら+3000に戻る")
    const vanilla = put(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", vanilla) === getCard(VANILLA).levels?.[0]?.bp, "系統を持たないスピリットには付かない")
}

console.log("=== 2. 037-2 アルティメットがいるとき+4000に置き換わる（+2000とは重ならない） ===")
{
    const s = game("mail-aura")
    const mail = put(s, "p1", MAIL, 1) // Lv1・BP2000
    assert(effectiveBp(s, "p1", mail) === 4000, "メイルは+2000")
    putUlt(s, "p1", DRAG, 1)
    assert(effectiveBp(s, "p1", mail) === 6000, "アルティメットがいると+4000だけ（+6000にはならない）")
    const vanilla = put(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", vanilla) === getCard(VANILLA).levels?.[0]?.bp, "天霊でないスピリットには付かない")
    assert(effectiveBp(s, "p1", s.players.p1.field.ultimates[0]!) === 6000, "天霊でないアルティメットには付かない")
}

console.log("=== 3. 006-1 相手によって破壊されたとき、手札の赤バーストを条件無視で発動 ===")
{
    const s = game("lightning-hand-burst")
    put(s, "p1", LIGHTNING, 1)
    const tiger = put(s, "p1", TIGER, 1) // 竜人
    s.players.p1.hand = [SOGEK, VANILLA]
    destroySpirit(s, "p1", tiger.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.includes(SOGEK) === false, "手札の双光気弾が発動に使われた")
    assert(s.players.p1.deck.length === 38, "バースト効果で2枚ドローした")
    assert(s.players.p1.trashCards.includes(SOGEK) === true, "発動したバーストはトラッシュへ置かれた")
}
{
    const s = game("lightning-own-destroy")
    put(s, "p1", LIGHTNING, 1)
    const tiger = put(s, "p1", TIGER, 1)
    s.players.p1.hand = [SOGEK]
    destroySpirit(s, "p1", tiger.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p1.hand.includes(SOGEK) === true, "自分の効果での破壊では発動しない")
    assert(s.players.p1.deck.length === 40, "ドローしていない")
}

console.log("=== 4. 006-2 このアタックの間、相手の破壊時効果は発揮されない ===")
scenario({
    name: "lightning-suppress-ondestroy",
    start: {
        phase: "attack",
        me: { spirits: [{ card: LIGHTNING, label: "ライトニング", cores: 3 }] },
        opp: { spirits: [{ card: PANSY, label: "カメロン", cores: 1 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ライトニング") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("カメロン") })
        t.closeFlash()
    },
    expect: [
        "自分.ライトニング.疲労: false → true",
        "相手.カメロン.場所: フィールド → なし",
        "相手.トラッシュ: なし → カメロンパン",
        "相手.リザーブ: 10 → 11",
    ],
})
scenario({
    name: "lightning-lv2-not-suppress",
    start: {
        phase: "attack",
        me: { spirits: [{ card: LIGHTNING, label: "ライトニング", cores: 2 }] },
        opp: { spirits: [{ card: PANSY, label: "カメロン", cores: 1 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ライトニング") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("カメロン") })
        t.closeFlash()
    },
    expect: [
        "自分.ライトニング.疲労: false → true",
        "相手.カメロン.場所: フィールド → なし",
        "相手.デッキ枚数: 40 → 39",
        "相手.手札: なし → ロクケラトプス",
        "相手.トラッシュ: なし → カメロンパン",
        "相手.リザーブ: 10 → 11",
    ],
})

console.log("=== 5. 053-3 クリティカルヒット：BP6000以下のスピリットにブロックされたらライフを減らす ===")
scenario({
    name: "calibus-critical-hit",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: CALIBUS, label: "キャリバス", cores: 1 }] },
        opp: {
            spirits: [
                { card: JAD, label: "ジャド", cores: 1 },
                { card: METAL, label: "メタル", cores: 3 },
            ],
        },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("キャリバス") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("メタル") })
        t.closeFlash()
    },
    expect: [
        "自分.キャリバス.疲労: false → true",
        "相手.ジャド.場所: フィールド → なし",
        "相手.メタル.場所: フィールド → なし",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ジャドバルジャー、メタルバーン、ロクケラトプス",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 15",
    ],
})
scenario({
    name: "calibus-critical-miss",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: CALIBUS, label: "キャリバス", cores: 1 }] },
        opp: {
            deck: [BATTLEFIELD, ...Array.from({ length: 39 }, () => VANILLA)],
            spirits: [
                { card: JAD, label: "ジャド", cores: 1 },
                { card: METAL, label: "メタル", cores: 3 },
            ],
        },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("キャリバス") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("メタル") })
        t.closeFlash()
    },
    expect: [
        "自分.キャリバス.疲労: false → true",
        "相手.ジャド.場所: フィールド → なし",
        "相手.メタル.場所: フィールド → なし",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ジャドバルジャー、メタルバーン、燃え尽きた戦場",
        "相手.リザーブ: 10 → 14",
    ],
})

console.log("=== 6. X03-2 スピリットのコアすべてを移し、1個以上置けたらライフを減らす ===")
scenario({
    name: "asura-core-drain",
    start: {
        phase: "attack",
        me: {
            ultimates: [{ card: ASURA, label: "アスラ", cores: 1 }],
            spirits: [
                { card: VANILLA, label: "ロク1", cores: 1 },
                { card: VANILLA, label: "ロク2", cores: 1 },
            ],
            trash: [VANILLA],
        },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アスラ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.アスラ.疲労: false → true",
        "自分.アスラ.コア: 1 → 3",
        "自分.アスラ.Lv: 3 → 4",
        "自分.アスラ.BP: 15000 → 25000",
        "自分.ロク1.場所: フィールド → なし",
        "自分.ロク2.場所: フィールド → なし",
        "自分.手札: なし → ロクケラトプス",
        "自分.トラッシュ: ロクケラトプス → ロクケラトプス、ロクケラトプス",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ロクケラトプス",
        "相手.ライフ: 5 → 3",
        "相手.リザーブ: 10 → 12",
    ],
})
scenario({
    name: "asura-no-spirits-no-life",
    start: {
        phase: "attack",
        me: { ultimates: [{ card: ASURA, label: "アスラ", cores: 1 }], trash: [VANILLA] },
        opp: { spirits: [{ card: JAD, label: "ジャド", cores: 1 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アスラ") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ジャド") })
        t.closeFlash()
    },
    expect: [
        "自分.アスラ.疲労: false → true",
        "自分.手札: なし → ロクケラトプス",
        "自分.トラッシュ: ロクケラトプス → なし",
        "相手.ジャド.場所: フィールド → なし",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ジャドバルジャー、ロクケラトプス",
        "相手.リザーブ: 10 → 11",
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1175）")
