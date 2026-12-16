// smoke パート1479（PROMO15 u01：F1 setBurstFromHand.then / F2 destroyedCoresTo.renjinOnly）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const P01 = "P15-01" // 鎧角獣クアドロン（赤・スピリット・コスト4）
const P02 = "P15-02" // 水拳童子（青・スピリット・コスト3・闘神）
const P03 = "P15-03" // 紫煙鹿（紫・スピリット・コスト2）
const P04 = "P15-04" // ツチグモキッド（黄・スピリット・コスト3・妖戒）
const P05 = "P15-05" // 機巧獣クロパルド（白・スピリット・コスト4・機獣）
const P06 = "P15-06" // 玄天龍ホクシンドラゴン（赤・スピリット・コスト5）
const P07 = "P15-07" // 風魔アカオバード（緑・スピリット・コスト3・忍風）
const P08 = "P15-08" // 戦国龍ソウルドラゴン・滅（赤・スピリット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const BURST_CARD = "BS14-010" // 皇牙獣キンタローグ・ベアー（バースト持ち）
const ULT_CARD = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const HEAVY_ARMOR = "BS18-031" // ジェロニモンド（白・重装甲:赤/白・Lv1 BP3000）
const HAND_ON_DESTROY = "BS01-032" // ガウルム（紫・Lv2破壊時手札戻り・BP5000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(P01).name === "鎧角獣クアドロン" && getCard(P01).type === "spirit", "P15-01は鎧角獣クアドロン")
    assert(getCard(P02).name === "水拳童子" && getCard(P02).type === "spirit", "P15-02は水拳童子")
    assert(getCard(P03).name === "紫煙鹿" && getCard(P03).type === "spirit", "P15-03は紫煙鹿")
    assert(getCard(P04).name === "ツチグモキッド" && getCard(P04).type === "spirit", "P15-04はツチグモキッド")
    assert(getCard(P05).name === "機巧獣クロパルド" && getCard(P05).type === "spirit", "P15-05は機巧獣クロパルド")
    assert(getCard(P06).name === "玄天龍ホクシンドラゴン" && getCard(P06).type === "spirit", "P15-06は玄天龍ホクシンドラゴン")
    assert(getCard(P07).name === "風魔アカオバード" && getCard(P07).type === "spirit", "P15-07は風魔アカオバード")
    assert(getCard(P08).name === "戦国龍ソウルドラゴン・滅" && getCard(P08).type === "spirit", "P15-08は戦国龍ソウルドラゴン・滅")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(BURST_CARD).name === "皇牙獣キンタローグ・ベアー", "BURST_CARDは皇牙獣キンタローグ・ベアー")
    assert(getCard(ULT_CARD).name === "アルティメット・ドラグサウルス" && getCard(ULT_CARD).type === "ultimate", "ULT_CARDはアルティメット・ドラグサウルス")
    assert(getCard(HEAVY_ARMOR).name === "ジェロニモンド", "HEAVY_ARMORはジェロニモンド")
    assert(getCard(HAND_ON_DESTROY).name === "ガウルム", "HAND_ON_DESTROYはガウルム")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passBothFlashes(s: GameState): void {
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

console.log("=== 1. F1 動く場面: P15-06 アタック時に手札のバーストをセットして BP+3000（同ターン既セット可） ===")
{
    const s = game("f1-ok", true)
    const me = put(s, "p1", P06, 1) // Lv1 BP4000
    placeBurst(s, "p1", BURST_CARD)
    s.players.p1.burstSetThisTurn = true
    s.players.p1.hand = [BURST_CARD]
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "アタック時にバーストセットの選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p1.burst === BURST_CARD && s.players.p1.hand.length === 0, "既に同ターンセット済みでも新たにバーストがセットされる")
    assert(effectiveBp(s, "p1", me) === 7000, "セットに成功したのでアタック中 BP+3000（4000→7000）される")
}

console.log("=== 2. F1 動かない場面: P15-06 セットをスキップ／手札にバースト持ち無しで BP 上がらず ===")
{
    const s1 = game("f1-skip", true)
    const me1 = put(s1, "p1", P06, 1)
    s1.players.p1.hand = [BURST_CARD]
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(s1.pendingChoice !== null && s1.pendingChoice.kind === "card", "セット選択が出る")
    handleAction(s1, "p1", { type: "resolveChoice" })
    assert(s1.players.p1.burst === null, "スキップしたのでセットされない")
    assert(effectiveBp(s1, "p1", me1) === 4000, "スキップしたので BP+3000 されない")

    const s2 = game("f1-nocand", true)
    const me2 = put(s2, "p1", P06, 1)
    s2.players.p1.hand = [VANILLA]
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.pendingChoice === null, "候補が無いので選択待ちは出ない")
    assert(effectiveBp(s2, "p1", me2) === 4000, "候補が無いため BP+3000 されない")
}

console.log("=== 3. F2 動く場面: P15-08 連刃で相手の重装甲スピリット(ソウルコア付き)とアルティメットをBP破壊 ===")
{
    const s = game("f2-ok", true)
    const me = put(s, "p1", P08, 4) // 計4個（通常3+ソウルコア1）。連刃後も3個でLv2 BP10000維持
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    me.soulCoreOn = true
    const oppArmor = put(s, "p2", HEAVY_ARMOR, 3) // 計3個（通常2+ソウルコア1、重装甲:赤/白、Lv2 BP6000）
    s.players.p2.soulCore = { zone: "instance", instanceId: oppArmor.instanceId }
    oppArmor.soulCoreOn = true
    const oppUlt = put(s, "p2", ULT_CARD, 2) // 通常コア2（Lv3 BP6000）
    s.players.p2.reserve = 0
    s.players.p2.trashCores = 0

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // 08-1【連刃】の任意発動確認に「はい」
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "連刃の発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.battle?.renjin !== undefined, "連刃が立っている")
    passBothFlashes(s)

    // 相手は2体でブロック（1体目宣言→2体目選択）
    handleAction(s, "p2", { type: "block", instanceId: oppArmor.instanceId })
    assert(s.pendingChoice !== null, "連刃の2体目ブロッカー選択が出る")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: oppUlt.instanceId })
    passBothFlashes(s)

    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "相手の2体ともBP比較で破壊された")
    assert(s.players.p2.reserve === 1, "重装甲持ちスピリットとアルティメットの通常コア計4個はボイドへ、ソウルコア1個だけリザーブへ戻った")
    assert(s.players.p2.trashCores === 0, "トラッシュにも置かれていない")
    const p2SoulZone: string | undefined = s.players.p2.soulCore?.zone
    assert(p2SoulZone === "reserve", "破壊された個体上のソウルコアだけはボイドに行かずリザーブへ戻った")
}

console.log("=== 4. F2 動かない場面: 連刃なし通常BP破壊／破壊時手札戻り／連刃支払いでLv1低下 ===")
{
    // 4a: 連刃なし
    const s1 = game("f2-norenjin", true)
    const me1 = put(s1, "p1", P08, 3) // Lv2（ソウルコアなし→連刃不可）
    const opp1 = put(s1, "p2", VANILLA, 2)
    s1.players.p2.reserve = 0
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(s1.battle?.renjin === undefined, "連刃は立っていない")
    passBothFlashes(s1)
    handleAction(s1, "p2", { type: "block", instanceId: opp1.instanceId })
    passBothFlashes(s1)
    assert(s1.players.p2.field.spirits.length === 0, "通常BP比較で相手スピリットを破壊")
    assert(s1.players.p2.reserve === 2, "連刃なしなのでコア2個は通常どおりリザーブへ戻る")

    // 4b: 破壊時効果で手札に戻る個体
    const s2 = game("f2-bounce", true)
    const me2 = put(s2, "p1", P08, 4) // 計4個（連刃後もLv2維持）
    s2.players.p1.soulCore = { zone: "instance", instanceId: me2.instanceId }
    me2.soulCoreOn = true
    const opp2 = put(s2, "p2", HAND_ON_DESTROY, 3) // Lv2 コア3（破壊時手札戻り）
    s2.players.p2.reserve = 0
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    passBothFlashes(s2)
    handleAction(s2, "p2", { type: "block", instanceId: opp2.instanceId })
    passBothFlashes(s2)
    assert(s2.players.p2.hand.includes(HAND_ON_DESTROY), "ガウルムは破壊時効果で手札に戻った")
    assert(s2.players.p2.reserve === 3, "手札に戻った個体のコア3個はボイドに行かずリザーブへ戻る")

    // 4c: 連刃のソウルコア支払いでLv1に下がる場合（Q2717 + whileEntry）
    const s3 = game("f2-lvdown", true)
    const me3 = put(s3, "p1", P08, 3) // 計3個（通常2+ソウルコア1=Lv2）。連刃支払いで2個=Lv1に低下
    s3.players.p1.soulCore = { zone: "instance", instanceId: me3.instanceId }
    me3.soulCoreOn = true
    const opp3 = put(s3, "p2", VANILLA, 2)
    s3.players.p2.reserve = 0
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! })
    passBothFlashes(s3)
    handleAction(s3, "p2", { type: "block", instanceId: opp3.instanceId })
    passBothFlashes(s3)
    assert(s3.players.p2.field.spirits.length === 0, "Lv1に下がってもBP7000で相手を破壊")
    assert(s3.players.p2.reserve === 2, "連刃支払いでLv1に下がったため08-2は効かずコア2個はリザーブへ戻る")
}

console.log("=== 5. ソウルコア参照の継続効果（P15-02・P15-05） ===")
{
    const s = game("sc-aura", false)
    const p02 = put(s, "p1", P02, 1) // 闘神 Lv1 BP3000
    const p05 = put(s, "p1", P05, 1) // 機獣 Lv1 BP3000
    assert(effectiveBp(s, "p1", p02) === 3000 && effectiveBp(s, "p1", p05) === 3000, "ソウルコア無しではBP+3000されない")
    s.players.p1.soulCore = { zone: "instance", instanceId: p02.instanceId }
    assert(effectiveBp(s, "p1", p02) === 6000, "水拳童子にソウルコアを置くと自身がBP+3000される")
    s.players.p1.soulCore = { zone: "instance", instanceId: p05.instanceId }
    assert(effectiveBp(s, "p1", p05) === 6000, "機巧獣クロパルドにソウルコアを置くと自身がBP+3000される")
}

console.log("すべてのチェックに合格しました 🎉（part1479）")
