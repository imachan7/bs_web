// smoke パート1326（BSC15-u02 新部品 F1・F2・F5：
// F1 trashReturnOnOwnBurstActivated（BSC15-003 サトリデーモン）／
// F2 burst alsoOnVanishByOpponent（BSC15-005 ソーグリズリー）／
// F5 chooseActionMode payableOnly（BSC15-X01 リューマン・ゴッドブレイカー）。issue #1017）
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx, Side } from "./scenario"

const GOZ = "BSC15-002" // ゴズデーモン（紫・スピリット・コスト4・Lv2 BP3000・【呪撃】）
const SATORI = "BSC15-003" // サトリデーモン（紫・スピリット・コスト5）
const SOG = "BSC15-005" // ソーグリズリー（緑・スピリット・コスト8）
const TANK = "BSC15-006" // ヘヴィ・タンクモービルT-35（白・スピリット・コスト4）
const NEMEA = "BSC15-008" // ネメアーリオン（黄・スピリット・コスト3・Lv1 BP3000）
const X01 = "BSC15-X01" // リューマン・ゴッドブレイカー（赤・スピリット・コスト8・Lv2 BP10000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3 BP6000）
const RYU1 = "BS01-004" // ドラグノ偵察兵（系統：竜人）
const RYU2 = "BS01-014" // ドラグノ祈祷師（系統：竜人）
const VENOM = "BS04-095" // ヴェノムショット（メイン：相手のスピリット1体のコア1個をボイドに置く）
const POISON = "BS01-129" // ポイズンシュート（フラッシュ：スピリット1体のコア1個を持ち主のリザーブに置く）
const FLAME = "BS01-121" // フレイムダンス（フラッシュ：BP4000以下のスピリット1体を破壊する）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOZ).name === "ゴズデーモン" && getCard(GOZ).type === "spirit", "GOZはゴズデーモン")
    assert(getCard(SATORI).name === "サトリデーモン" && getCard(SATORI).type === "spirit", "SATORIはサトリデーモン")
    assert(getCard(SOG).name === "ソーグリズリー" && getCard(SOG).type === "spirit", "SOGはソーグリズリー")
    assert(getCard(TANK).name === "ヘヴィ・タンクモービルT-35" && getCard(TANK).type === "spirit", "TANKはヘヴィ・タンクモービルT-35")
    assert(getCard(NEMEA).name === "ネメアーリオン" && getCard(NEMEA).type === "spirit", "NEMEAはネメアーリオン")
    assert(getCard(X01).name === "リューマン・ゴッドブレイカー" && getCard(X01).type === "spirit", "X01はリューマン・ゴッドブレイカー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(RYU1).family.includes("竜人") && getCard(RYU2).family.includes("竜人"), "RYU1/RYU2は系統：竜人")
    assert(getCard(VENOM).name === "ヴェノムショット" && getCard(POISON).name === "ポイズンシュート" && getCard(FLAME).name === "フレイムダンス", "マジック3枚の名前")
}

// 「発動しますか？」の確認と、モード選択・カード選択の待ちに答える（part1310 と同じ形）
const answerChoice = (t: ScenarioCtx, side: Side, re: RegExp) => {
    const pc = t.state.pendingChoice
    if (!pc) return
    if (pc.kind === "option" && pc.options) {
        t.act(side, { type: "resolveChoice", option: pc.options.find((o) => re.test(o) && !/しない|しません/.test(o)) ?? pc.options[0] ?? "" })
    } else if (pc.kind === "card") {
        t.act(side, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    } else {
        t.act(side, { type: "resolveChoice" })
    }
}

console.log("=== F1 BSC15-003-e1 トラッシュにあるこのスピリットカードは、自分のバースト発動後に手札に戻る ===")
scenario({
    name: "F1-自分のバースト発動後、トラッシュのサトリデーモン2枚が両方手札に戻る（Q11473）",
    start: {
        turn: "opp", phase: "attack",
        me: { burst: NEMEA, trash: [SATORI, SATORI] },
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
        "自分.バースト: ネメアーリオン → なし",
        "自分.トラッシュ: サトリデーモン、サトリデーモン → なし",
        "自分.手札: なし → サトリデーモン、サトリデーモン",
        "自分.ネメアーリオン.場所: なし → フィールド",
        "自分.ネメアーリオン.疲労: なし → false",
        "自分.ネメアーリオン.コア: なし → 1",
        "自分.ネメアーリオン.Lv: なし → 1",
        "自分.ネメアーリオン.BP: なし → 3000",
    ],
})
scenario({
    name: "F1-自身をバーストとして使った発動では、解決後にトラッシュへ置かれた札は戻らない（発動前からあった同名は戻る）",
    start: {
        turn: "opp", phase: "attack",
        me: { burst: SATORI, trash: [SATORI] },
        opp: { spirits: [{ card: VANILLA, label: "V", cores: 2 }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("V") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "相手.V.疲労: false → true",
        "相手.V.コア: 2 → 1",
        "相手.V.Lv: 2 → 1",
        "相手.V.BP: 3000 → 1000",
        "相手.リザーブ: 10 → 11",
        "自分.ライフ: 5 → 4",
        "自分.リザーブ: 10 → 11",
        "自分.バースト: サトリデーモン → なし",
        "自分.手札: なし → サトリデーモン",
    ],
})
scenario({
    name: "F1-相手のバースト発動では、自分のトラッシュのサトリデーモンは戻らない",
    start: {
        turn: "me", phase: "attack",
        me: { spirits: [{ card: VANILLA, label: "V" }], trash: [SATORI] },
        opp: { burst: NEMEA },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("V") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.V.疲労: false → true",
        "相手.ライフ: 5 → 4",
        "相手.バースト: ネメアーリオン → なし",
        "相手.ネメアーリオン.場所: なし → フィールド",
        "相手.ネメアーリオン.疲労: なし → false",
        "相手.ネメアーリオン.コア: なし → 1",
        "相手.ネメアーリオン.Lv: なし → 1",
        "相手.ネメアーリオン.BP: なし → 3000",
    ],
})

console.log("=== F2 BSC15-005-e1 【バースト：相手による自分のスピリット破壊/消滅後】相手のスピリット2体を疲労させる。この効果発揮後、自分のアルティメットがいるとき、このスピリットカードを召喚する ===")
scenario({
    name: "F2-相手の効果で自分のスピリットが消滅したら発動し、相手2体を疲労させて召喚する",
    start: {
        turn: "opp", phase: "main",
        me: { burst: SOG, spirits: [{ card: VANILLA, label: "A" }], ultimates: [{ card: ULT, label: "U" }] },
        opp: { hand: [VENOM], spirits: [{ card: VANILLA, label: "B" }, { card: VANILLA, label: "C" }] },
    },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "main", targetInstanceId: t.id("A") })
    },
    expect: [
        "相手.手札: ヴェノムショット → なし",
        "相手.トラッシュ: なし → ヴェノムショット",
        "相手.リザーブ: 10 → 5",
        "相手.トラッシュのコア: 0 → 5",
        "相手.B.疲労: false → true",
        "相手.C.疲労: false → true",
        "自分.A.場所: フィールド → なし",
        "自分.トラッシュ: なし → ロクケラトプス",
        "自分.バースト: ソーグリズリー → なし",
        "自分.リザーブ: 10 → 9",
        "自分.ソーグリズリー.場所: なし → フィールド",
        "自分.ソーグリズリー.疲労: なし → false",
        "自分.ソーグリズリー.コア: なし → 1",
        "自分.ソーグリズリー.Lv: なし → 1",
        "自分.ソーグリズリー.BP: なし → 6000",
    ],
})
scenario({
    name: "F2-自分の効果で自分のスピリットが消滅しても発動しない",
    start: {
        turn: "opp", phase: "attack",
        me: { burst: SOG, hand: [POISON], spirits: [{ card: VANILLA, label: "A" }], ultimates: [{ card: ULT, label: "U" }] },
        opp: { spirits: [{ card: VANILLA, label: "B" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("B") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("A") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "相手.B.疲労: false → true",
        "自分.A.場所: フィールド → なし",
        "自分.手札: ポイズンシュート → なし",
        "自分.トラッシュ: なし → ポイズンシュート、ロクケラトプス",
        "自分.リザーブ: 10 → 7",
        "自分.トラッシュのコア: 0 → 5",
        "自分.ライフ: 5 → 4",
    ],
})
scenario({
    name: "F2-消滅で発動する指定のない破壊バーストは、相手の効果による消滅では発動しない",
    start: {
        turn: "opp", phase: "main",
        me: { burst: TANK, spirits: [{ card: VANILLA, label: "A" }] },
        opp: { hand: [VENOM], spirits: [{ card: VANILLA, label: "B" }] },
    },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "main", targetInstanceId: t.id("A") })
    },
    expect: [
        "相手.手札: ヴェノムショット → なし",
        "相手.トラッシュ: なし → ヴェノムショット",
        "相手.リザーブ: 10 → 5",
        "相手.トラッシュのコア: 0 → 5",
        "自分.A.場所: フィールド → なし",
        "自分.トラッシュ: なし → ロクケラトプス",
    ],
})
scenario({
    name: "F2-相手の効果で破壊されたときは従来どおり発動する",
    start: {
        turn: "opp", phase: "attack",
        me: { burst: SOG, spirits: [{ card: VANILLA, label: "A" }], ultimates: [{ card: ULT, label: "U" }] },
        opp: { hand: [FLAME], spirits: [{ card: VANILLA, label: "B" }, { card: VANILLA, label: "C" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("B") })
        t.act("me", { type: "pass" }) // フラッシュの優先権は防御側から
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("A") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [
        "相手.B.疲労: false → true",
        "相手.C.疲労: false → true",
        "相手.手札: フレイムダンス → なし",
        "相手.トラッシュ: なし → フレイムダンス",
        "相手.リザーブ: 10 → 7",
        "相手.トラッシュのコア: 0 → 3",
        "自分.A.場所: フィールド → なし",
        "自分.トラッシュ: なし → ロクケラトプス",
        "自分.バースト: ソーグリズリー → なし",
        "自分.ライフ: 5 → 4",
        "自分.リザーブ: 10 → 11",
        "自分.ソーグリズリー.場所: なし → フィールド",
        "自分.ソーグリズリー.疲労: なし → false",
        "自分.ソーグリズリー.コア: なし → 1",
        "自分.ソーグリズリー.Lv: なし → 1",
        "自分.ソーグリズリー.BP: なし → 6000",
    ],
})

console.log("=== F5 BSC15-X01-e2 Lv2･Lv3『このスピリットのアタック時』自分の手札にある、アルティメットカード1枚か、系統：「竜人」を持つスピリットカード2枚を破棄することで、このスピリットは回復する ===")
scenario({
    name: "F5-両方払えるとき、アルティメットカード1枚を破棄して回復する",
    start: {
        turn: "me", phase: "attack",
        me: { hand: [ULT, RYU1, RYU2], spirits: [{ card: X01, label: "X", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.手札: アルティメット・ドラグサウルス、ドラグノ偵察兵、ドラグノ祈祷師 → ドラグノ偵察兵、ドラグノ祈祷師",
        "自分.トラッシュ: なし → アルティメット・ドラグサウルス",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})
scenario({
    name: "F5-竜人2枚だけ払えるとき、その組で破棄して回復する（モード選択は出ない）",
    start: {
        turn: "me", phase: "attack",
        me: { hand: [RYU1, RYU2], spirits: [{ card: X01, label: "X", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.手札: ドラグノ偵察兵、ドラグノ祈祷師 → なし",
        "自分.トラッシュ: なし → ドラグノ偵察兵、ドラグノ祈祷師",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})
scenario({
    name: "F5-竜人1枚しかなくどちらも払えないとき、確認を出さず不発（破棄も回復もしない）",
    start: {
        turn: "me", phase: "attack", interactive: true,
        me: { hand: [RYU1], spirits: [{ card: X01, label: "X", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        assert(t.state.pendingChoice === null, "払えないときは確認の選択待ちが出ない")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.X.疲労: false → true",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})
scenario({
    name: "F5-対話では払えるモードだけが提示され、竜人2枚の組を選んで回復する",
    start: {
        turn: "me", phase: "attack", interactive: true,
        me: { hand: [ULT, RYU1, RYU2], spirits: [{ card: X01, label: "X", cores: 3 }] },
        opp: { spirits: [{ card: VANILLA, label: "V" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("X") })
        answerChoice(t, "me", /はい|発動/) // 発動確認
        answerChoice(t, "me", /竜人/) // モード選択
        answerChoice(t, "me", /./) // 破棄するカード選択（出た場合）
        answerChoice(t, "me", /./)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [
        "自分.手札: アルティメット・ドラグサウルス、ドラグノ偵察兵、ドラグノ祈祷師 → アルティメット・ドラグサウルス",
        "自分.トラッシュ: なし → ドラグノ偵察兵、ドラグノ祈祷師",
        "相手.ライフ: 5 → 4",
        "相手.リザーブ: 10 → 11",
    ],
})

console.log("=== BSC15-002-e2 Lv2『このスピリットのアタック時』【呪撃】（対象はブロックしていた相手のスピリット1体。アルティメットには発揮しない） ===")
scenario({
    name: "呪撃-アルティメットがブロックしたときは発揮しない（#981確定）",
    start: {
        turn: "me", phase: "attack",
        me: { spirits: [{ card: GOZ, label: "G", cores: 2 }] },
        opp: { ultimates: [{ card: ULT, label: "U", cores: 3 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("G") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("U") })
        t.closeFlash()
    },
    expect: [
        "自分.G.場所: フィールド → なし",
        "自分.トラッシュ: なし → ゴズデーモン",
        "自分.リザーブ: 10 → 12",
        "相手.U.疲労: false → true",
    ],
})
scenario({
    name: "呪撃-スピリットがブロックしたときはバトル終了時に破壊する（BP比較で勝ったブロッカーも）",
    start: {
        turn: "me", phase: "attack",
        me: { spirits: [{ card: GOZ, label: "G", cores: 2 }] },
        opp: { spirits: [{ card: VANILLA, label: "V", cores: 3 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("G") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("V") })
        t.closeFlash()
    },
    expect: [
        "自分.G.場所: フィールド → なし",
        "自分.トラッシュ: なし → ゴズデーモン",
        "自分.リザーブ: 10 → 12",
        "相手.V.場所: フィールド → なし",
        "相手.トラッシュ: なし → ロクケラトプス",
        "相手.リザーブ: 10 → 13",
    ],
})

console.log("すべてのチェックに合格しました 🎉（part1326）")
