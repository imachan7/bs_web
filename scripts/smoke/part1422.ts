// smoke パート1422（BS33 u10：F21 familyGrant の ownSpiritMatches 条件、F22 immuneToEffects の発生源カード名・種別例外）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { boardResistanceAgainst, continuousEffectReaches } from "../../shared/rules"
import { grantReaches } from "../../shared/rules/lend"

const YAIBA = "BS33-X03" // 大名獣ヤイバノカミ（緑・スピリット・コスト6・Lv2コア3）
const TATENASHI = "BS33-040" // 源氏八騎 楯無フォートレス（白・スピリット・コスト8・機巧・武装）
const OMODAKA = "BS33-038" // 源氏八騎 沢瀉・ザ・ブシドー（白・スピリット・コスト6）
const USUGANE = "BS31-044" // 源氏八騎 薄金ストライカー（白・スピリット・コスト5）
const SAIUN = "BS31-040" // 機巧武者サイウン（白・スピリット・コスト3・機巧BP+3000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・新生/爬獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(YAIBA).name === "大名獣ヤイバノカミ" && getCard(YAIBA).type === "spirit", "YAIBAは大名獣ヤイバノカミ")
    assert(getCard(TATENASHI).name === "源氏八騎 楯無フォートレス" && getCard(TATENASHI).type === "spirit", "TATENASHIは源氏八騎 楯無フォートレス")
    assert(getCard(OMODAKA).name === "源氏八騎 沢瀉・ザ・ブシドー" && getCard(OMODAKA).type === "spirit", "OMODAKAは源氏八騎 沢瀉・ザ・ブシドー")
    assert(getCard(USUGANE).name === "源氏八騎 薄金ストライカー" && getCard(USUGANE).type === "spirit", "USUGANEは源氏八騎 薄金ストライカー")
    assert(getCard(SAIUN).name === "機巧武者サイウン" && getCard(SAIUN).type === "spirit", "SAIUNは機巧武者サイウン")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット・ドラグサウルス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance> | null) {
    for (const x of [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses]) {
        delete x.soulCoreOn
    }
    if (inst === null) {
        s.players[pid].soulCore = { zone: "reserve" }
    } else {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
}

console.log("=== 1. F21 動く場面：Lv2ヤイバノカミ＋別の自分のスピリットにソウルコアがある間、自分のアルティメットすべてが系統「家臣」を持つ ===")
{
    const s = game("f21-on")
    const yaiba = putSpirit(s, "p1", YAIBA, 3) // Lv2
    const ally = putSpirit(s, "p1", VANILLA, 1)
    const ult1 = putUltimate(s, "p1", ULT, 1)
    const ult2 = putUltimate(s, "p1", ULT, 1)
    const oppUlt = putUltimate(s, "p2", ULT, 1)
    placeSoulCoreOn(s, "p1", ally)

    assert(spiritHasFamily(s, "p1", ult1, "家臣") === true, "自分のアルティメット1体目に系統「家臣」が付与される")
    assert(spiritHasFamily(s, "p1", ult2, "家臣") === true, "自分のアルティメット2体目にも系統「家臣」が付与される")
    assert(spiritHasFamily(s, "p1", ally, "家臣") === false, "自分のスピリットには付与されない")
    assert(spiritHasFamily(s, "p2", oppUlt, "家臣") === false, "相手のアルティメットには付与されない")

    // ヤイバノカミ自身にソウルコアがある場合も成立
    placeSoulCoreOn(s, "p1", yaiba)
    assert(spiritHasFamily(s, "p1", ult1, "家臣") === true, "ヤイバノカミ自身にソウルコアがある場合も系統「家臣」が付与される")
}

console.log("=== 2. F21 動かない場面：Lv1のとき、ソウルコアがアルティメットまたはリザーブにあるときは付与されない ===")
{
    const s = game("f21-off")
    const yaiba = putSpirit(s, "p1", YAIBA, 1) // Lv1
    const ally = putSpirit(s, "p1", VANILLA, 1)
    const ult = putUltimate(s, "p1", ULT, 1)

    placeSoulCoreOn(s, "p1", ally)
    assert(spiritHasFamily(s, "p1", ult, "家臣") === false, "Lv1では自分のスピリットにソウルコアがあっても付与されない")

    yaiba.cores = 3 // Lv2
    placeSoulCoreOn(s, "p1", ult)
    assert(spiritHasFamily(s, "p1", ult, "家臣") === false, "ソウルコアが自分のアルティメットにあるときは付与されない")

    placeSoulCoreOn(s, "p1", null)
    assert(spiritHasFamily(s, "p1", ult, "家臣") === false, "ソウルコアがリザーブにあるときは付与されない")
}

console.log("=== 3. F22 動く場面（防ぐ）：源氏を含むスピリット以外の一切の効果を受けない ===")
{
    const s = game("f22-block")
    const tatenashi = putSpirit(s, "p1", TATENASHI, 1) // Lv1 BP6000
    const ownSaiun = putSpirit(s, "p1", SAIUN, 1) // 源氏を含まない自分のスピリット（機巧BP+3000）
    const oppVanilla = putSpirit(s, "p2", VANILLA, 1)
    const oppGenji = putSpirit(s, "p2", USUGANE, 1)

    // 自分・相手の源氏を含まないスピリットや他種別の効果はすべて止まる
    assert(
        boardResistanceAgainst(s, "p1", tatenashi, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceInstanceId: oppVanilla.instanceId, sourceCardId: VANILLA })?.category === "fullImmune",
        "相手の源氏を含まないスピリットの効果を受けない",
    )
    for (const srcType of ["magic", "nexus", "brave", "ultimate"] as const) {
        assert(
            boardResistanceAgainst(s, "p1", tatenashi, { op: "destroy", scope: "area", actorPid: "p2", sourceType: srcType, sourceCardId: USUGANE })?.category === "fullImmune",
            `名前に源氏を含んでも種別が${srcType}なら効果を受けない`,
        )
    }
    assert(
        boardResistanceAgainst(s, "p1", tatenashi, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceInstanceId: oppGenji.instanceId, sourceCardId: USUGANE, burst: true })?.category === "fullImmune",
        "名前に源氏を含むスピリットでもバースト効果は受けない",
    )
    assert(
        boardResistanceAgainst(s, "p1", tatenashi, { op: "other", scope: "area", actorPid: "p1", sourceType: "spirit", sourceInstanceId: ownSaiun.instanceId, sourceCardId: SAIUN })?.category === "fullImmune",
        "自分の源氏を含まないスピリットの効果を受けない",
    )
    assert(
        effectiveBp(s, "p1", tatenashi) === 6000,
        "自分の源氏を含まないスピリット（サイウン）の機巧BP+3000オーラも受けない",
    )
    assert(
        continuousEffectReaches(s, "p1", tatenashi, { pid: "p1", type: "spirit", instanceId: ownSaiun.instanceId, cardId: SAIUN }) === false,
        "源氏を含まない自分のスピリットの継続効果は届かない",
    )
}

console.log("=== 4. F22 動かない場面（例外）：自分・相手の「源氏」を含むスピリットの効果と自身の効果は受ける ===")
{
    const s = game("f22-allow")
    const tatenashi = putSpirit(s, "p1", TATENASHI, 1)
    const ownGenji = putSpirit(s, "p1", OMODAKA, 1)
    const oppGenji = putSpirit(s, "p2", USUGANE, 1)

    assert(
        boardResistanceAgainst(s, "p1", tatenashi, { op: "other", scope: "area", actorPid: "p1", sourceType: "spirit", sourceInstanceId: ownGenji.instanceId, sourceCardId: OMODAKA }) === null,
        "自分の「源氏」を含むスピリットの効果は受ける",
    )
    assert(
        boardResistanceAgainst(s, "p1", tatenashi, { op: "bounce", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceInstanceId: oppGenji.instanceId, sourceCardId: USUGANE }) === null,
        "相手の「源氏」を含むスピリットの効果は受ける",
    )
    assert(
        boardResistanceAgainst(s, "p1", tatenashi, { op: "other", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceInstanceId: tatenashi.instanceId, sourceCardId: TATENASHI }) === null,
        "このスピリット自身の効果は受ける",
    )
    assert(
        continuousEffectReaches(s, "p1", tatenashi, { pid: "p1", type: "spirit", instanceId: ownGenji.instanceId, cardId: OMODAKA }) === true,
        "自分の「源氏」を含むスピリットの継続効果は届く",
    )
    assert(
        continuousEffectReaches(s, "p1", tatenashi, { pid: "p2", type: "spirit", instanceId: oppGenji.instanceId, cardId: USUGANE }) === true,
        "相手の「源氏」を含むスピリットの継続効果は届く",
    )
    // BS33-038（沢瀉・ザ・ブシドー）の effectGrant が楯無フォートレスに届くことも実データで確認
    const omodakaGrant = getCard(OMODAKA).effects.find((e) => e.kind === "effectGrant")!
    assert(
        omodakaGrant.kind === "effectGrant" && grantReaches(s, "p1", ownGenji, omodakaGrant, tatenashi) === true,
        "BS33-038（源氏スピリット）の effectGrant が楯無フォートレスに届く",
    )

    // バトルのBP比較による破壊は通常どおり受ける
    const sb = game("f22-battle")
    const atk = putSpirit(sb, "p1", TATENASHI, 1) // Lv1 BP6000
    const blk = putSpirit(sb, "p2", TATENASHI, 2) // Lv2 BP10000
    act(sb, "p1", { type: "nextPhase" })
    act(sb, "p1", { type: "attack", instanceId: atk.instanceId })
    act(sb, "p2", { type: "pass" })
    act(sb, "p1", { type: "pass" })
    act(sb, "p2", { type: "block", instanceId: blk.instanceId })
    act(sb, "p2", { type: "pass" })
    act(sb, "p1", { type: "pass" })
    assert(
        !sb.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId),
        "BP比較で負ければ破壊される",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1422）")
