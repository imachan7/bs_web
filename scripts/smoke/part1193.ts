// smoke パート1193（プロモ u04：P14-17・19・21・22・23・28・35・37・38。
// 新しく足した部品＝ownMagicColorless の全色・期間・useOnly、selfHasBraveFamily、消滅待機での pay+remainOnFieldSelf）
import { assert, createGame, createInstance, destroySpirit, effectiveBp, getCard, refreshLevelAsOverrides, fireSummonTrigger, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { hasSuperArmorAgainst } from "../../shared/rules/constraints"
import { magicEffectiveColors } from "../../shared/cost"
import { attachBrave } from "../../server/src/logic/brave"
import { scenario } from "./scenario"

const FIRST = "P14-17" // ファーストスタードラゴン（赤・コスト6）
const CRYSTAL = "P14-19" // 結晶世界（白ネクサス）
const BETRAYER = "P14-21" // 反逆者ベトレイヤー・デーモン（紫・コスト6）
const PARMEN = "P14-22" // 重装兵長パルメニオン（青・コスト5）
const DOUBLE = "P14-23" // 真・守護神ダブルバーン（白・コスト8）
const KOMETSUKI = "P14-28" // 呪甲士コメツキ（緑・コスト3）
const PATTON = "P14-35" // 機動剣聖タンク・モービル・パットン（白・コスト6）
const MARMARIAN = "P14-37" // 碧海の剣聖マーマリアン（青・コスト3）
const SERGEANT = "P14-38" // リューマン・サージェント（赤・コスト4）
const STAR_BRAVE = "BS11-059" // レチクル・アームズ（青ブレイヴ・星魂・コスト3）
const SWORD_BRAVE = "P13-17" // 封印されし神剣（赤ブレイヴ・剣刃・コスト4）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BIG = "BS21-005" // ブレード・プテラス（赤・コスト4・バニラ）
const ULT = "BS24-061" // アルティメット・シャ・ズー（紫・アルティメット・コスト4）
const ATK_ULT = "BS24-065" // アルティメット・ジガワスプ（緑・コスト3。Lv3 のアタックには効果が無い）
const PURPLE_MAGIC = "BS17-075" // ストラングルフォッグ（紫マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [FIRST, "ファーストスタードラゴン"], [CRYSTAL, "結晶世界"], [BETRAYER, "反逆者ベトレイヤー・デーモン"], [PARMEN, "重装兵長パルメニオン"],
        [DOUBLE, "真・守護神ダブルバーン"], [KOMETSUKI, "呪甲士コメツキ"], [PATTON, "機動剣聖タンク・モービル・パットン"], [MARMARIAN, "碧海の剣聖マーマリアン"],
        [SERGEANT, "リューマン・サージェント"], [STAR_BRAVE, "レチクル・アームズ"], [SWORD_BRAVE, "封印されし神剣"], [ULT, "アルティメット・シャ・ズー"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は ${name}`)
    assert(getCard(STAR_BRAVE).family.includes("星魂") && getCard(SWORD_BRAVE).family.includes("剣刃"), "手札用ブレイヴの系統")
    assert(getCard(ULT).type === "ultimate", "ULT はアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.trashCards = []
        p.field.nexuses = []
        p.field.spirits = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const byOpp = { sourcePid: "p2" as PlayerId, sourceType: "spirit" as const }
const onField = (s: GameState, pid: PlayerId, id: string): boolean => s.players[pid].field.spirits.some((x) => x.instanceId === id)

console.log("=== 17-1 相手に破壊されたとき、手札の星魂ブレイヴを無償召喚して疲労状態で残る ===")
{
    const s = game("u04a")
    const f = put(s, "p1", FIRST, 3)
    s.players.p1.hand = [STAR_BRAVE]
    destroySpirit(s, "p1", f.instanceId, "destroy", byOpp)
    assert(onField(s, "p1", f.instanceId) && f.isRested === true, "疲労状態で残った")
    assert(!s.players.p1.hand.includes(STAR_BRAVE), "手札のブレイヴを召喚した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === STAR_BRAVE) || s.players.p1.field.combinedBraves.some((x) => x.cardId === STAR_BRAVE), "ブレイヴが場に出た")
}
{
    const s = game("u04b")
    const f = put(s, "p1", FIRST, 3)
    s.players.p1.hand = [VAN]
    destroySpirit(s, "p1", f.instanceId, "destroy", byOpp)
    assert(!onField(s, "p1", f.instanceId), "手札に星魂ブレイヴが無ければ残れず破壊される")
}
{
    const s = game("u04c")
    const f = put(s, "p1", FIRST, 3)
    s.players.p1.hand = [STAR_BRAVE]
    destroySpirit(s, "p1", f.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!onField(s, "p1", f.instanceId) && s.players.p1.hand.includes(STAR_BRAVE), "自分の効果での破壊では誘発しない")
}

console.log("=== 17-2・17-3 合体アタックでBP+3000。相手のアルティメットにブロックされたらさらに+5000 ===")
scenario({
    name: "first-star-blocked-by-ultimate",
    start: {
        me: { spirits: [{ card: FIRST, label: "ファースト", cores: 3, brave: { card: STAR_BRAVE, label: "レチクル" } }] },
        opp: { ultimates: [{ card: ULT, label: "シャズー", cores: 4 }] },
    },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("ファースト") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("シャズー") })
        const bp = effectiveBp(t.state, t.me, t.inst("ファースト"))
        assert(bp === 7000 + 2000 + 3000 + 5000, `ブロックされて合計+8000（BP${String(bp)}）`)
    },
    expect: [],
    ignore: /.*/,
})
scenario({
    name: "first-star-blocked-by-spirit",
    start: {
        me: { spirits: [{ card: FIRST, label: "ファースト", cores: 3, brave: { card: STAR_BRAVE, label: "レチクル" } }] },
        opp: { spirits: [{ card: BIG, label: "プテラス" }] },
    },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("ファースト") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("プテラス") })
        const bp = effectiveBp(t.state, t.me, t.inst("ファースト"))
        assert(bp === 7000 + 2000 + 3000, `スピリットのブロックでは+3000だけ（BP${String(bp)}）`)
    },
    expect: [],
    ignore: /.*/,
})

console.log("=== 19-1 相手のアルティメットとバトルしている自分のスピリットがBP+5000 ===")
scenario({
    name: "crystal-vs-ultimate",
    start: {
        turn: "opp",
        me: { spirits: [{ card: VAN, label: "ロクケラ" }], nexuses: [{ card: CRYSTAL, label: "結晶", cores: 1 }] },
        opp: { ultimates: [{ card: ATK_ULT, label: "ジガワスプ", cores: 1 }] },
    },
    steps(t) {
        t.act("opp", { type: "nextPhase" })
        t.act("opp", { type: "attack", instanceId: t.id("ジガワスプ") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("ロクケラ") })
        const bp = effectiveBp(t.state, t.me, t.inst("ロクケラ"))
        assert(bp === 1000 + 5000, `アルティメットとバトル中は+5000（BP${String(bp)}）`)
    },
    expect: [],
    ignore: /.*/,
})
scenario({
    name: "crystal-vs-spirit",
    start: {
        turn: "opp",
        me: { spirits: [{ card: VAN, label: "ロクケラ" }], nexuses: [{ card: CRYSTAL, label: "結晶", cores: 1 }] },
        opp: { spirits: [{ card: BIG, label: "プテラス" }] },
    },
    steps(t) {
        t.act("opp", { type: "nextPhase" })
        t.act("opp", { type: "attack", instanceId: t.id("プテラス") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("ロクケラ") })
        const bp = effectiveBp(t.state, t.me, t.inst("ロクケラ"))
        assert(bp === 1000, `スピリットとのバトルでは上がらない（BP${String(bp)}）`)
    },
    expect: [],
    ignore: /.*/,
})

console.log("=== 19-2 Lv2：自分の合体スピリットがブロックされたとき、ボイドからコア1個を自分のスピリットに置く ===")
scenario({
    name: "crystal-combined-blocked",
    start: {
        me: { spirits: [{ card: BIG, label: "ロクケラ", cores: 1, brave: { card: STAR_BRAVE, label: "レチクル" } }], nexuses: [{ card: CRYSTAL, label: "結晶", cores: 1 }] },
        opp: { spirits: [{ card: VAN, label: "プテラス" }] },
    },
    steps(t) {
        const before = t.inst("ロクケラ").cores
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("ロクケラ") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("プテラス") })
        assert(t.inst("ロクケラ").cores === before + 1, `合体スピリットがブロックされたのでコア+1（${String(before)}→${String(t.inst("ロクケラ").cores)}）`)
    },
    expect: [],
    ignore: /.*/,
})
scenario({
    name: "crystal-plain-blocked",
    start: {
        me: { spirits: [{ card: VAN, label: "ロクケラ", cores: 1 }], nexuses: [{ card: CRYSTAL, label: "結晶", cores: 1 }] },
        opp: { spirits: [{ card: BIG, label: "プテラス" }] },
    },
    steps(t) {
        const before = t.inst("ロクケラ").cores
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("ロクケラ") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("プテラス") })
        assert(t.inst("ロクケラ").cores === before, "合体していないスピリットがブロックされても置かない")
    },
    expect: [],
    ignore: /.*/,
})

console.log("=== 21-2 相手による破壊・消滅のとき、手札1枚を破棄してコアを置き疲労状態で残る ===")
{
    const s = game("u04f")
    const b = put(s, "p1", BETRAYER, 2) // Lv2
    s.players.p1.hand = [VAN]
    destroySpirit(s, "p1", b.instanceId, "destroy", byOpp)
    assert(onField(s, "p1", b.instanceId) && b.isRested === true, "破壊は疲労状態で残った")
    assert(b.cores === 3 && s.players.p1.trashCards.includes(VAN) && s.players.p1.hand.length === 0, "手札1枚を破棄し、コア1個を置いた")
}
{
    const s = game("u04g")
    const b = put(s, "p1", BETRAYER, 2)
    s.players.p1.hand = []
    destroySpirit(s, "p1", b.instanceId, "destroy", byOpp)
    assert(!onField(s, "p1", b.instanceId), "手札0枚なら残れない")
}
{
    const s = game("u04h")
    const b = put(s, "p1", BETRAYER, 2)
    s.players.p1.hand = [VAN]
    destroySpirit(s, "p1", b.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!onField(s, "p1", b.instanceId), "自分の効果での破壊では誘発しない")
}
{
    const s = game("u04i")
    const b = put(s, "p1", BETRAYER, 2)
    const opp = put(s, "p2", VAN, 1)
    s.players.p1.hand = [VAN]
    resolveAction(s, "p2", opp, { type: "removeCores", side: "opponent", from: ["spirit"], to: "void", targets: 1, count: "all" })
    assert(onField(s, "p1", b.instanceId), "相手の効果でコアが0個になった消滅でも残る")
    assert(b.isRested === true && b.cores === 1 && b.waiting === undefined, "疲労状態・置いたコア1個で、待機は解けている")
    assert(s.players.p1.trashCards.includes(VAN), "手札1枚を破棄した")
}
{
    const s = game("u04j")
    const b = put(s, "p1", BETRAYER, 2)
    s.players.p1.hand = [VAN]
    resolveAction(s, "p1", b, { type: "removeCores", side: "own", from: ["spirit"], to: "void", targets: 1, count: "all" })
    assert(!onField(s, "p1", b.instanceId), "自分の効果での消滅では誘発しない")
    assert(s.players.p1.hand.includes(VAN), "手札は破棄していない")
}
{
    const s = game("u04k")
    const b = put(s, "p1", BETRAYER, 1) // Lv1 では誘発しない
    s.players.p1.hand = [VAN]
    destroySpirit(s, "p1", b.instanceId, "destroy", byOpp)
    assert(!onField(s, "p1", b.instanceId), "Lv1 では残れない")
}

console.log("=== 21-1 手札は相手の効果を受けない／21-3 アタックステップのマジックは無色 ===")
{
    const s = game("u04l")
    const betrayer = put(s, "p1", BETRAYER, 2)
    const magic = getCard(PURPLE_MAGIC)
    s.phase = "attack"
    assert(magicEffectiveColors(s, "p1", magic).length === 1, "Lv2 では働かない")
    betrayer.cores = 4
    refreshLevelAsOverrides(s)
    assert(magicEffectiveColors(s, "p1", magic).length === 0, "自分のアタックステップに使うマジックは無色")
    assert(magicEffectiveColors(s, "p1", magic, true).length === 1, "バーストの発動では色は変わらない（Q17877）")
    s.phase = "main"
    assert(magicEffectiveColors(s, "p1", magic).length === 1, "メインステップでは変わらない")
    s.phase = "attack"
    s.turnPlayer = "p2"
    assert(magicEffectiveColors(s, "p1", magic).length === 1, "相手のターンには変わらない")
    s.turnPlayer = "p1"
    assert(magicEffectiveColors(s, "p1", magic).length === 0, "相手のターンが終わって自分のターンに戻れば無色")
}

console.log("=== 22-3 22-2 でスピリットを破壊できたときだけBP+3000 ===")
scenario({
    name: "parmenion-attack-destroys",
    start: { me: { spirits: [{ card: PARMEN, label: "パルメニオン", cores: 1 }] }, opp: { spirits: [{ card: VAN, label: "ロクケラ" }] } },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("パルメニオン") })
        assert(!t.state.players[t.opp].field.spirits.some((x) => x.cardId === VAN), "コスト3以下の相手のスピリットを破壊した")
        assert(effectiveBp(t.state, t.me, t.inst("パルメニオン")) === 4000 + 3000, "破壊できたのでBP+3000")
    },
    expect: [],
    ignore: /.*/,
})
scenario({
    name: "parmenion-attack-no-target",
    start: { me: { spirits: [{ card: PARMEN, label: "パルメニオン", cores: 1 }] }, opp: { spirits: [{ card: BIG, label: "プテラス" }] } },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("パルメニオン") })
        assert(t.state.players[t.opp].field.spirits.some((x) => x.cardId === BIG), "コスト4の相手は候補外")
        assert(effectiveBp(t.state, t.me, t.inst("パルメニオン")) === 4000, "破壊できなければBP+3000しない")
    },
    expect: [],
    ignore: /.*/,
})
scenario({
    name: "parmenion-ultimate-not-target",
    start: { me: { spirits: [{ card: PARMEN, label: "パルメニオン", cores: 1 }] }, opp: { ultimates: [{ card: ULT, label: "シャズー", cores: 4 }] } },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("パルメニオン") })
        assert(t.state.players[t.opp].field.ultimates.length === 1, "アルティメットは候補外")
        assert(effectiveBp(t.state, t.me, t.inst("パルメニオン")) === 4000, "BP+3000しない")
    },
    expect: [],
    ignore: /.*/,
})

console.log("=== 23-2 剣刃ブレイヴとの合体アタックで、ターンに1回回復する ===")
scenario({
    name: "double-burn-sword",
    start: { me: { spirits: [{ card: DOUBLE, label: "ダブルバーン", cores: 3, rested: false, brave: { card: SWORD_BRAVE, label: "神剣" } }] }, opp: { spirits: [] } },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("ダブルバーン") })
        assert(t.inst("ダブルバーン").isRested === false, "アタックで疲労したあと、剣刃との合体時の効果で回復した")
    },
    expect: [],
    ignore: /.*/,
})
scenario({
    name: "double-burn-other-brave",
    start: { me: { spirits: [{ card: DOUBLE, label: "ダブルバーン", cores: 3, rested: false, brave: { card: STAR_BRAVE, label: "レチクル" } }] }, opp: { spirits: [] } },
    steps(t) {
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("ダブルバーン") })
        assert(t.inst("ダブルバーン").isRested === true, "剣刃以外のブレイヴとの合体では回復しない")
    },
    expect: [],
    ignore: /.*/,
})

console.log("=== 28 召喚時に相手の合体スピリットを疲労させ、連鎖で[赤]・[赤][赤] ===")
{
    const s = game("u04m")
    const host = put(s, "p2", BIG, 1)
    attachBrave(s, "p2", host, createInstance(SWORD_BRAVE, s.turn, 0))
    const plain = put(s, "p2", VAN, 1)
    s.players.p2.field.nexuses.push(createInstance(CRYSTAL, s.turn, 1))
    const weak = put(s, "p2", VAN, 1)
    const me = put(s, "p1", KOMETSUKI, 1)
    s.players.p1.field.spirits.push(createInstance(VAN, s.turn, 1)) // 赤シンボル1つ
    s.players.p1.field.spirits.push(createInstance(VAN, s.turn, 1)) // 赤シンボル計3つ
    refreshLevelAsOverrides(s)
    fireSummonTrigger(s, "p1", me)
    assert(host.isRested === true && plain.isRested === false, "合体スピリットだけを疲労させた")
    assert(s.players.p2.field.nexuses.length === 0, "[赤]：相手のネクサスを破壊した")
    assert([weak, plain].filter((x) => onField(s, "p2", x.instanceId)).length === 1, "[赤][赤]：BP4000以下の相手のスピリット1体だけを破壊した")
}
{
    const s = game("u04n")
    const plain = put(s, "p2", VAN, 1)
    s.players.p2.field.nexuses.push(createInstance(CRYSTAL, s.turn, 1))
    const me = put(s, "p1", KOMETSUKI, 1) // 緑。赤シンボルなし
    fireSummonTrigger(s, "p1", me)
    assert(plain.isRested === false && onField(s, "p2", plain.instanceId), "合体スピリットがいなければ不発")
    assert(s.players.p2.field.nexuses.length === 1, "赤シンボルがなければ連鎖は発揮しない")
}

console.log("=== 35-2 Lv2：合体スピリット/合体アルティメットに【超装甲：赤/黄】を与える ===")
{
    const s = game("u04o")
    const pat = put(s, "p1", PATTON, 2)
    attachBrave(s, "p1", pat, createInstance(SWORD_BRAVE, s.turn, 0))
    const plain = put(s, "p1", VAN, 1)
    refreshLevelAsOverrides(s)
    const red = getCard(VAN).colors
    assert(red.includes("red"), "前提：相手の赤")
    // 【超装甲】の判定は効果解決で見る：相手の赤いスピリットの効果で破壊しようとする
    assert(hasSuperArmorAgainst(s, pat, ["red"]) && hasSuperArmorAgainst(s, pat, ["yellow"]), "合体スピリットは相手の赤/黄の効果を受けない（自身も）")
    assert(!hasSuperArmorAgainst(s, pat, ["purple"]), "紫の効果は受ける")
    assert(!hasSuperArmorAgainst(s, plain, ["red"]), "合体していないスピリットには付かない")
}

console.log("=== 37 合体アタックで2枚引き1枚破棄。連鎖で緑シンボルがあればコア1個 ===")
scenario({
    name: "marmarian-green",
    start: {
        me: { spirits: [{ card: MARMARIAN, label: "マーマリアン", cores: 1, brave: { card: STAR_BRAVE, label: "レチクル" } }, { card: "BS01-050", label: "緑" }], hand: [] },
        opp: { spirits: [] },
    },
    steps(t) {
        const deck = t.state.players[t.me].deck.length
        const cores = t.inst("マーマリアン").cores
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("マーマリアン") })
        assert(t.state.players[t.me].deck.length === deck - 2, "2枚引いた")
        assert(t.inst("マーマリアン").cores === cores + 1, "緑シンボルがあるのでコア+1")
        assert(t.state.players[t.me].hand.length === 1 && t.state.players[t.me].trashCards.length === 1, "2枚引いて1枚破棄した")
    },
    expect: [],
    ignore: /.*/,
})
scenario({
    name: "marmarian-no-green",
    start: {
        me: { spirits: [{ card: MARMARIAN, label: "マーマリアン", cores: 1, brave: { card: STAR_BRAVE, label: "レチクル" } }], hand: [] },
        opp: { spirits: [] },
    },
    steps(t) {
        const cores = t.inst("マーマリアン").cores
        t.act("me", { type: "nextPhase" })
        t.act("me", { type: "attack", instanceId: t.id("マーマリアン") })
        assert(t.inst("マーマリアン").cores === cores, "緑シンボルがなければ連鎖は発揮しない")
        assert(t.state.players[t.me].hand.length === 1, "ドローと破棄は行う")
    },
    expect: [],
    ignore: /.*/,
})

console.log("=== 38-1 トラッシュのリューマン（自分以外）を手札に戻す／38-2 アルティメット召喚に赤を足す ===")
{
    const s = game("u04p")
    const me = put(s, "p1", SERGEANT, 1)
    s.players.p1.trashCards = [SERGEANT, VAN]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === 0, "［リューマン・サージェント］自身・リューマンでないカードは戻せない")
}
{
    const s = game("u04q")
    const me = put(s, "p1", SERGEANT, 1)
    s.players.p1.trashCards = [SERGEANT, VAN, "SD26-007"]
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === "SD26-007", "名前にリューマンを含むアルティメットカードを1枚手札に戻した")
    assert(s.players.p1.trashCards.includes(SERGEANT), "自身と同名のカードは残る")
}

console.log("すべてのチェックに合格しました 🎉（part1193）")
