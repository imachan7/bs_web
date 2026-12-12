// smoke パート1329（BSC17-u03 新部品 F7・F3・F4＋X01-3 の then・X02-2 の anyZone。issue #1026）
// F7：系統限定で Lv1 コストを0に固定（BSC17-X02-3。levelCostMod.familyFilter＋setLv1）
// F3：相手のセットバーストを手札に戻す（BSC15-007-1。discard from:"burst" dest:"hand"）
// F4：相手の効果による消滅時に残る（BSC15-007-2。reviveOnDestroy.onVanishByOpponent＋cost.voidOneToSelf）
// BSC17-X03-1 オニクワガーの『このアタック時』回復（coverage 未実行の解消。issue #1037）
import { assert, createGame, createInstance, destroySpirit, effectiveCost, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { scenario } from "./scenario"

const ONIKUWAGA = "BSC17-X03" // アルティメット・オニクワガー（緑・アルティメット・コスト5・Lv3コア1）
const GASSHA = "BSC17-X02" // 骸皇アルティメット・ギ・ガッシャ（紫・アルティメット・コスト8）
const BAZEL = "BSC17-X01" // 究極の爆炎アルティメット・バゼル（赤・アルティメット・コスト7）
const TOURMALINE = "BSC15-007" // トルマリンドラグーン（白・スピリット・コスト6）
const DEMOBONE = "BS08-010" // デモ・ボーン（紫・スピリット・コスト1・系統：無魔・Lv1コア1）
const BAARAL = "BS15-X02" // 虚皇帝ネザード・バァラル（相手のスピリットすべてのLvコスト+1）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3コア1）
const JIGEN = "BS16-080" // 次元断（バースト：自分のライフ減少後、相手のスピリット1体を手札に戻す）
const NEMEA = "BSC15-008" // ネメアーリオン（バースト：このスピリットカードを召喚する）
const RAVEN = "BS28-033" // ノイジーレイヴン（バースト効果を持つスピリットカード）
const VENOM = "BS04-095" // ヴェノムショット（メイン：相手のスピリット1体のコア1個をボイドに置く）
const POISON = "BS01-129" // ポイズンシュート（フラッシュ：スピリット1体のコア1個を持ち主のリザーブに置く）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ONIKUWAGA).name === "アルティメット・オニクワガー" && getCard(ONIKUWAGA).type === "ultimate", "ONIKUWAGAはオニクワガー")
    assert(getCard(GASSHA).name === "骸皇アルティメット・ギ・ガッシャ" && getCard(GASSHA).type === "ultimate", "GASSHAはギ・ガッシャ")
    assert(getCard(BAZEL).name === "究極の爆炎アルティメット・バゼル" && getCard(BAZEL).type === "ultimate", "BAZELはバゼル")
    assert(getCard(TOURMALINE).name === "トルマリンドラグーン" && getCard(TOURMALINE).type === "spirit", "TOURMALINEはトルマリンドラグーン")
    assert(getCard(DEMOBONE).family.includes("無魔") && getCard(DEMOBONE).cost === 1, "DEMOBONEは系統：無魔")
    assert(getCard(BAARAL).name === "虚皇帝ネザード・バァラル", "BAARALはネザード・バァラル")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).family.includes("無魔"), "VANILLAは無魔でない")
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(JIGEN).effects.some((e) => e.kind === "burst") && getCard(RAVEN).effects.some((e) => e.kind === "burst"), "JIGEN/RAVENはバースト効果を持つ")
}

console.log("=== F7 BSC17-X02-3 無魔のスピリットはコア0個で召喚でき、相手のLvコスト+1でも0のまま（Q19620・Q19621） ===")
scenario({
    name: "F7-無魔スピリットをコア0個で召喚し、相手のLvコスト+1があっても消滅しない",
    start: {
        turn: "me", phase: "main",
        me: { hand: [DEMOBONE], ultimates: [{ card: GASSHA, label: "G" }] },
        opp: { spirits: [{ card: BAARAL, label: "B" }] },
    },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, cores: 0 })
    },
    expect: [
        "自分.手札: デモ・ボーン → なし",
        "自分.デモ・ボーン.場所: なし → フィールド",
        "自分.デモ・ボーン.疲労: なし → false",
        "自分.デモ・ボーン.コア: なし → 0",
        "自分.デモ・ボーン.Lv: なし → 1",
        "自分.デモ・ボーン.BP: なし → 1000",
        "自分.リザーブ: 10 → 9",
        "自分.トラッシュのコア: 0 → 1",
    ],
})
scenario({
    name: "F7-系統：無魔でないスピリットはコア0個で召喚できない",
    start: {
        turn: "me", phase: "main",
        me: { hand: [VANILLA], ultimates: [{ card: GASSHA, label: "G" }] },
    },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0, cores: 0 })
    },
    expect: [],
})

console.log("=== F7 ギ・ガッシャが場を離れれば、コア0個の無魔スピリットは維持コア割れで消滅する ===")
{
    const s: GameState = createGame("f7-sweep", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    const put = (pid: PlayerId, cardId: string, cores: number, ultimate = false) => {
        const inst = createInstance(cardId, s.turn - 1, cores)
        ;(ultimate ? s.players[pid].field.ultimates : s.players[pid].field.spirits).push(inst)
        return inst
    }
    const gassha = put("p1", GASSHA, 1, true)
    const demo = put("p1", DEMOBONE, 0)
    refreshLevelAsOverrides(s)
    assert(s.players.p1.field.spirits.includes(demo), "固定が効いている間はコア0個でも場に残る")
    destroySpirit(s, "p1", gassha.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    handleAction(s, "p1", { type: "nextPhase" })
    assert(!s.players.p1.field.spirits.includes(demo), "ギ・ガッシャが離れたらコア0個の無魔は消滅する")
    assert(s.players.p1.trashCards.includes(DEMOBONE), "消滅したデモ・ボーンはトラッシュへ")
    // X02-2：召喚するときコスト5として扱う（紫シンボル3つで軽減して2。手札以外からの召喚でも）
    const s2: GameState = createGame("x02-cost", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s2)
    for (let i = 0; i < 3; i++) s2.players.p1.field.spirits.push(createInstance(DEMOBONE, 1, 1))
    refreshLevelAsOverrides(s2)
    assert(effectiveCost(s2, "p1", getCard(GASSHA)) === 2, "手札からの召喚コストは5-紫3=2")
    assert(effectiveCost(s2, "p1", getCard(GASSHA), false, [], false, false) === 2, "手札以外からの召喚でもコスト5として扱う")
}

console.log("=== F3 BSC15-007-1 相手のバーストを手札に戻し、自分のアルティメットがいれば召喚する ===")
scenario({
    name: "F3-相手のセットバーストが手札に戻り、トルマリンドラグーンが召喚される",
    start: {
        turn: "opp", phase: "attack",
        me: { burst: TOURMALINE, ultimates: [{ card: ULT, label: "U" }] },
        opp: { burst: JIGEN, spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("V") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "相手.V.疲労: false → true",
        "自分.ライフ: 5 → 4",
        "自分.バースト: トルマリンドラグーン → なし",
        "自分.トルマリンドラグーン.場所: なし → フィールド",
        "自分.トルマリンドラグーン.疲労: なし → false",
        "自分.トルマリンドラグーン.コア: なし → 1",
        "自分.トルマリンドラグーン.Lv: なし → 1",
        "自分.トルマリンドラグーン.BP: なし → 4000",
        "相手.バースト: 次元断 → なし",
        "相手.手札: なし → 次元断",
    ],
})
scenario({
    name: "F3-相手のバーストが無くても、自分のアルティメットがいれば召喚される（Q11482）",
    start: {
        turn: "opp", phase: "attack",
        me: { burst: TOURMALINE, ultimates: [{ card: ULT, label: "U" }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("V") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "相手.V.疲労: false → true",
        "自分.ライフ: 5 → 4",
        "自分.バースト: トルマリンドラグーン → なし",
        "自分.トルマリンドラグーン.場所: なし → フィールド",
        "自分.トルマリンドラグーン.疲労: なし → false",
        "自分.トルマリンドラグーン.コア: なし → 1",
        "自分.トルマリンドラグーン.Lv: なし → 1",
        "自分.トルマリンドラグーン.BP: なし → 4000",
    ],
})

console.log("=== F4 BSC15-007-2 相手の効果で消滅するとき、ボイドからコア1個を置いて疲労状態で残る ===")
scenario({
    name: "F4-相手のマジックでコア0個になっても、ボイドから1個置いて疲労状態で残る",
    start: {
        turn: "opp", phase: "main",
        me: { spirits: [{ card: TOURMALINE, label: "T" }] },
        opp: { hand: [VENOM] },
    },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "main", targetInstanceId: t.id("T") })
    },
    expect: [
        "相手.手札: ヴェノムショット → なし",
        "相手.トラッシュ: なし → ヴェノムショット",
        "相手.リザーブ: 10 → 5",
        "相手.トラッシュのコア: 0 → 5",
        "自分.T.疲労: false → true",
    ],
})
scenario({
    name: "F4-自分の効果で消滅するときは残らない",
    start: {
        turn: "opp", phase: "attack",
        me: { hand: [POISON], spirits: [{ card: TOURMALINE, label: "T" }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("V") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("T") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "相手.V.疲労: false → true",
        "自分.T.場所: フィールド → なし",
        "自分.手札: ポイズンシュート → なし",
        "自分.トラッシュ: なし → トルマリンドラグーン、ポイズンシュート",
        "自分.リザーブ: 10 → 7",
        "自分.トラッシュのコア: 0 → 5",
        "自分.ライフ: 5 → 4",
    ],
})

console.log("=== X01-3 バーストを発動したときだけ、その後手札のバースト持ちをセットできる ===")
scenario({
    name: "X01-3-セット中のバーストを条件無視で発動し、解決後に手札のバースト持ちをセットする",
    start: {
        turn: "me", phase: "attack",
        me: { burst: NEMEA, hand: [RAVEN], ultimates: [{ card: BAZEL, label: "BZ", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("BZ") })
        // バースト解決後のセット選択に答える
        t.act("me", { type: "resolveChoice", cardIndex: t.state.pendingChoice?.cardIndices?.[0] ?? 0 })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.BZ.疲労: false → true",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ロクケラトプス",
        "自分.バースト: ネメアーリオン → ノイジーレイヴン",
        "自分.手札: ノイジーレイヴン → なし",
        "自分.ネメアーリオン.場所: なし → フィールド",
        "自分.ネメアーリオン.疲労: なし → false",
        "自分.ネメアーリオン.コア: なし → 1",
        "自分.ネメアーリオン.Lv: なし → 1",
        "自分.ネメアーリオン.BP: なし → 3000",
        "自分.リザーブ: 10 → 9",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})
scenario({
    name: "X01-3-セット中のバーストが無ければ、手札のバースト持ちもセットできない",
    start: {
        turn: "me", phase: "attack",
        me: { hand: [RAVEN], ultimates: [{ card: BAZEL, label: "BZ", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("BZ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.BZ.疲労: false → true",
        "相手.デッキ枚数: 40 → 39",
        "相手.トラッシュ: なし → ロクケラトプス",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})

console.log("=== BSC17-X03-1 このターン最初のアタックでオニクワガーは回復する（#1037） ===")
scenario({
    name: "X03-1-最初のアタックで回復する",
    start: {
        turn: "me", phase: "attack",
        me: { ultimates: [{ card: ONIKUWAGA, label: "OK", cores: 1 }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("OK") })
        assert(!t.inst("OK").isRested, "最初のアタックではアタック時の効果で回復している")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})
console.log("=== BSC17-X03-1 2回目のアタックではオニクワガーは回復しない（#1037） ===")
scenario({
    name: "X03-1-2回目のアタックでは回復しない",
    start: {
        turn: "me", phase: "attack",
        me: { spirits: [{ card: VANILLA, label: "V" }], ultimates: [{ card: ONIKUWAGA, label: "OK", cores: 1 }] },
        opp: { spirits: [{ card: VANILLA, label: "OV" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("V") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id("OK") })
        assert(t.inst("OK").isRested, "2回目のアタックでは回復しないので疲労したまま")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.V.疲労: false → true",
        "自分.OK.疲労: false → true",
        "相手.ライフ: 5 → 3",
        "相手.リザーブ: 10 → 12",
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1329）")
