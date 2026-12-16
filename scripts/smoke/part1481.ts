// smoke パート1481（PROMO15 u03：P15-17 ミニーズ大運動会・P15-18 レディ毛倡妓・P15-19 スピリットサンタ N1・P15-20 起導者メジシ N2。docs/design/PROMO15_UNITS.md）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { isMagicCard } from "../../shared/rules"
import { kidoColorsOf } from "../../shared/rules/keywordState"

const MINIS = "P15-17" // ミニーズ大運動会（赤・コスト2）
const LADY = "P15-18" // レディ毛倡妓（黄・コスト3）
const SANTA = "P15-19" // スピリットサンタ（6色・コスト3）
const MEJISHI = "P15-20" // 起導者メジシ（緑・コスト5・忍風）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非忍風）
const DRAW_A = "BS01-030" // グリプ・ハンズ（紫・召喚時1ドロー）
const DRAW_B = "BS01-038" // スケル・バイパー（紫・召喚時1ドロー）
const MAGIC = "BS32-076" // 畳返之術（緑・マジック）
const NINPU = "BS32-021" // 風魔ササクナイ（緑・忍風・起導なし）
const KIDO_ALL_NINPU = "BS32-027" // 風魔上忍トキザネ（緑・忍風・起導：全色）
const SBURST_GREEN = "BS32-023" // 異牙忍ジャガン（緑・Sバースト）
const SBURST_RED = "BS32-007" // 武者竜リンドウ（赤・Sバースト）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MINIS).name === "ミニーズ大運動会" && getCard(MINIS).type === "spirit", "P15-17はミニーズ大運動会")
    assert(getCard(LADY).name === "レディ毛倡妓" && getCard(LADY).type === "spirit", "P15-18はレディ毛倡妓")
    assert(getCard(SANTA).name === "スピリットサンタ" && getCard(SANTA).colors.length === 6, "P15-19は6色のスピリットサンタ")
    assert(getCard(MEJISHI).name === "起導者メジシ" && getCard(MEJISHI).family.includes("忍風"), "P15-20は忍風の起導者メジシ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(DRAW_A).name === "グリプ・ハンズ" && getCard(DRAW_B).name === "スケル・バイパー", "召喚時ドロー確認")
    assert(getCard(MAGIC).name === "畳返之術" && getCard(MAGIC).type === "magic", "MAGIC確認")
    assert(getCard(NINPU).name === "風魔ササクナイ" && getCard(NINPU).family.includes("忍風"), "NINPU確認")
    assert(getCard(KIDO_ALL_NINPU).name === "風魔上忍トキザネ" && getCard(KIDO_ALL_NINPU).family.includes("忍風"), "KIDO_ALL_NINPU確認")
    assert(getCard(SBURST_GREEN).name === "異牙忍ジャガン" && getCard(SBURST_GREEN).colors.includes("green"), "緑Sバースト確認")
    assert(getCard(SBURST_RED).name === "武者竜リンドウ" && getCard(SBURST_RED).colors.includes("red"), "赤Sバースト確認")
    assert(getCard(ULT).type === "ultimate", "ULT確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1. P15-17 ミニーズ大運動会（17-1・17-2） ===")
{
    const s = game("p15-17")
    const m1 = putSpirit(s, "p1", MINIS, 1)
    const ally = putSpirit(s, "p1", VANILLA, 1)
    const ult = putUltimate(s, "p1", ULT, 3)
    const oppMinis = putSpirit(s, "p2", MINIS, 1)
    const baseMinis = currentLevel(m1).bp
    const baseAlly = currentLevel(ally).bp
    const baseUlt = currentLevel(ult).bp
    assert(effectiveBp(s, "p1", m1) === baseMinis + 1000, "1体で自身もBP+1000（相手の同名は数えない）")
    assert(effectiveBp(s, "p1", ally) === baseAlly + 1000, "1体で味方スピリットもBP+1000")
    assert(effectiveBp(s, "p1", ult) === baseUlt, "自分のアルティメットはBPが上がらない")
    assert(effectiveBp(s, "p2", oppMinis) === baseMinis + 1000, "相手側も自身の1体分のみBP+1000")

    putSpirit(s, "p1", MINIS, 1)
    putSpirit(s, "p1", MINIS, 1)
    assert(effectiveBp(s, "p1", m1) === baseMinis + 9000, "3体で自分のスピリットすべてがBP+9000（Q19880）")
    assert(effectiveBp(s, "p1", ally) === baseAlly + 9000, "3体で味方スピリットもBP+9000")
    assert(effectiveBp(s, "p1", ult) === baseUlt, "3体でも自分のアルティメットは上がらない")
}

console.log("=== 2. P15-18 レディ毛倡妓（18-1・18-2） ===")
{
    const s = game("p15-18")
    assert(isMagicCard(getCard(LADY), "hand", s, "p1"), "手札ではマジックカードとして扱う（Q17959）")
    assert(!isMagicCard(getCard(LADY), "field", s, "p1"), "フィールドではマジックカードとして扱わない")

    const atk = putSpirit(s, "p1", VANILLA, 1) // BP1000
    const blk = putSpirit(s, "p2", MEJISHI, 1) // BP4000
    s.players.p1.hand.push(LADY)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス（p2）")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス（p1）")
    declareBlock(s, "p2", blk.instanceId)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ2パス（p2）")
    const ladyIdx = s.players.p1.hand.indexOf(LADY)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: ladyIdx, timing: "flash" }) === null, "フラッシュでレディ毛倡妓を使用")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ2パス（p2）")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ2パス（p1）")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === atk.instanceId), "BP比較せずバトル終了しアタッカー生存")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === blk.instanceId), "ブロッカーも生存")

    // 次のバトルでは通常どおりBPを比べる（Q17960）
    const atk2 = putSpirit(s, "p1", VANILLA, 1)
    const blk2 = putSpirit(s, "p2", MEJISHI, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "2回目のアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス")
    declareBlock(s, "p2", blk2.instanceId)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ2パス")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === atk2.instanceId), "次のバトルでは通常どおりBP比較で破壊される")

    // バトル中でないときもフラッシュで使用できる（何も起きない）
    s.phase = "main"
    s.players.p1.hand.push(LADY)
    const idx2 = s.players.p1.hand.indexOf(LADY)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: idx2, timing: "flash" }) === null, "バトル外でも使用可能")
}

console.log("=== 3. P15-19 スピリットサンタ（N1：動く・対話中断・動かない） ===")
{
    // 動く（非対話・ソウルコアあり）：両者がスピリットを無償召喚し召喚時ドロー発揮
    const s = game("p15-19-ok", false)
    const santa = putSpirit(s, "p1", SANTA, 2)
    putSoulOn(s, "p1", santa)
    s.players.p1.deck[0] = DRAW_A
    s.players.p2.deck[0] = DRAW_B
    const p1HandBefore = s.players.p1.hand.length
    const p2HandBefore = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: santa.instanceId }) === null, "サンタがアタック")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアをトラッシュに置いた")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DRAW_A), "自分がオープンしたスピリットを無償召喚")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === DRAW_B), "相手がオープンしたスピリットを無償召喚")
    assert(s.players.p1.hand.length === p1HandBefore + 1, "自分の召喚時ドローが発揮（Q17965）")
    assert(s.players.p2.hand.length === p2HandBefore + 1, "相手の召喚時ドローも発揮（Q17965）")

    // 動く（対話あり・中断再開）：相手が召喚し、自分は召喚しない（Q17967）
    const si = game("p15-19-interactive", true)
    const santaI = putSpirit(si, "p1", SANTA, 2)
    putSoulOn(si, "p1", santaI)
    si.players.p1.deck[0] = VANILLA
    si.players.p2.deck[0] = VANILLA
    assert(handleAction(si, "p1", { type: "attack", instanceId: santaI.instanceId }) === null, "対話：アタック宣言")
    assert(si.pendingChoice?.kind === "option" && si.pendingChoice.pid === "p1", "対話：任意効果の発動確認")
    assert(handleAction(si, "p1", { type: "resolveChoice", option: si.pendingChoice!.options![0]! }) === null, "対話：発動を承認")
    // 相手が先に召喚を決める
    assert(si.pendingChoice?.kind === "option" && si.pendingChoice.pid === "p2", "対話：相手が先に召喚を決める")
    assert(handleAction(si, "p2", { type: "resolveChoice", option: "召喚する" }) === null, "対話：相手が召喚するを選択")
    // 相手が置くコア数を選ぶ場合があれば進める
    if (si.pendingChoice?.pid === "p2") {
        assert(handleAction(si, "p2", { type: "resolveChoice", option: si.pendingChoice.options![0]! }) === null, "対話：相手の維持コア数決定")
    }
    // 次に自分が召喚を決める → 召喚しないを選ぶ
    assert(si.pendingChoice?.kind === "option" && si.pendingChoice.pid === "p1", "対話：次に自分が召喚を決める")
    assert(handleAction(si, "p1", { type: "resolveChoice", option: "召喚しない" }) === null, "対話：自分は召喚しないを選択")
    assert(si.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "相手は召喚されている")
    assert(!si.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "自分は召喚されていない（Q17967）")
    assert(si.players.p1.deck[si.players.p1.deck.length - 1] === VANILLA, "召喚しなかったカードは自分のデッキの下に戻る")

    // 動かない：マジックをオープンしたらデッキの下に戻る
    const sm = game("p15-19-magic", false)
    const santaM = putSpirit(sm, "p1", SANTA, 2)
    putSoulOn(sm, "p1", santaM)
    sm.players.p1.deck[0] = MAGIC
    sm.players.p2.deck[0] = MAGIC
    assert(handleAction(sm, "p1", { type: "attack", instanceId: santaM.instanceId }) === null, "マジック公開")
    assert(sm.players.p1.deck[sm.players.p1.deck.length - 1] === MAGIC, "自分のマジックはデッキの下へ")
    assert(sm.players.p2.deck[sm.players.p2.deck.length - 1] === MAGIC, "相手のマジックもデッキの下へ")

    // 動かない：片方のデッキが0枚なら pay 不成立でソウルコアも払わない
    const se = game("p15-19-empty", false)
    const santaE = putSpirit(se, "p1", SANTA, 2)
    putSoulOn(se, "p1", santaE)
    se.players.p2.deck = []
    assert(handleAction(se, "p1", { type: "attack", instanceId: santaE.instanceId }) === null, "相手デッキ0枚でアタック")
    assert(se.players.p1.soulCore?.zone === "instance", "片方デッキ0枚なら pay 不成立でソウルコアが動かない")
}

console.log("=== 4. P15-20 起導者メジシ（N2：起導ペア付与・20-2） ===")
{
    // 20-1 動く：忍風スピリットとメジシ自身に起導：緑が付与され、アタック時に緑のSバーストを発動できる
    const s = game("p15-20-ok", false)
    const mejishi = putSpirit(s, "p1", MEJISHI, 1) // Lv1
    const ninpu = putSpirit(s, "p1", NINPU, 2)
    const other = putSpirit(s, "p1", VANILLA, 2)
    const ult = putUltimate(s, "p1", ULT, 3)

    assert(spiritHasKeyword(s, "p1", ninpu, "kido"), "忍風スピリットは起導を持つ判定")
    assert(kidoColorsOf(s, "p1", ninpu).includes("green"), "忍風スピリットの起導色に緑が入る")
    assert(spiritHasKeyword(s, "p1", mejishi, "kido") && kidoColorsOf(s, "p1", mejishi).includes("green"), "メジシ自身も起導：緑を持つ（Q17971）")
    assert(!spiritHasKeyword(s, "p1", other, "kido") && kidoColorsOf(s, "p1", other).length === 0, "非忍風スピリットには付かない")
    assert(!spiritHasKeyword(s, "p1", ult, "kido") && kidoColorsOf(s, "p1", ult).length === 0, "アルティメットには付かない")

    // 付与された忍風スピリットで緑Sバーストを発動
    putSoulOn(s, "p1", ninpu)
    placeBurst(s, "p1", SBURST_GREEN)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ninpu.instanceId }) === null, "忍風スピリットがアタック")
    assert(s.players.p1.soulCore?.zone === "trash", "付与された起導でソウルコアをトラッシュに置いた")
    assert(s.players.p1.burst === null, "緑のSバーストが起導で発動した")

    // 20-1 動かない：セット中が赤のSバーストなら付与された起導：緑では発動できない
    const sRed = game("p15-20-red-burst", false)
    putSpirit(sRed, "p1", MEJISHI, 1)
    const ninpuR = putSpirit(sRed, "p1", NINPU, 2)
    putSoulOn(sRed, "p1", ninpuR)
    placeBurst(sRed, "p1", SBURST_RED)
    assert(handleAction(sRed, "p1", { type: "attack", instanceId: ninpuR.instanceId }) === null, "赤Sバーストでアタック")
    assert(sRed.players.p1.soulCore?.zone === "instance", "色が合わないためソウルコアを払わない")
    assert(sRed.players.p1.burst === SBURST_RED, "赤のSバーストは発動しない")

    // 20-1 動かない：元から起導：全色を持つ忍風スピリット（BS32-027）には重ねて付かない
    const sDup = game("p15-20-no-dup", true)
    putSpirit(sDup, "p1", MEJISHI, 1)
    const tokizane = putSpirit(sDup, "p1", KIDO_ALL_NINPU, 2)
    putSoulOn(sDup, "p1", tokizane)
    placeBurst(sDup, "p1", SBURST_GREEN)
    assert(handleAction(sDup, "p1", { type: "attack", instanceId: tokizane.instanceId }) === null, "トキザネがアタック")
    // 重複付与されていれば同時発揮順の選択か2回目の確認が出るが、1回だけ確認が出て断ればそのまま終わる
    assert(sDup.pendingChoice?.kind === "option", "素の起導の1回分だけ確認が出る")
    assert(handleAction(sDup, "p1", { type: "resolveChoice", option: sDup.pendingChoice!.options![1]! }) === null, "素の起導を断る")
    assert(sDup.pendingChoice === null, "元から起導：全色を持つ個体には起導：緑が重ねて付かず2回目の確認が出ない")

    // 20-2 動く：Lv2アタック時にリザーブのソウルコアを自分のスピリットに置ける
    const s2 = game("p15-20-lv2", false)
    const mejishiLv2 = putSpirit(s2, "p1", MEJISHI, 3) // Lv2
    s2.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s2, "p1", { type: "attack", instanceId: mejishiLv2.instanceId }) === null, "Lv2メジシがアタック")
    assert(mejishiLv2.soulCoreOn === true, "リザーブのソウルコアが自分のスピリットに置かれた")

    // 20-2 動かない：Lv1では発揮しない
    const s1 = game("p15-20-lv1", false)
    const mejishiLv1 = putSpirit(s1, "p1", MEJISHI, 1) // Lv1
    s1.players.p1.soulCore = { zone: "reserve" }
    assert(handleAction(s1, "p1", { type: "attack", instanceId: mejishiLv1.instanceId }) === null, "Lv1メジシがアタック")
    assert(s1.players.p1.soulCore?.zone === "reserve", "Lv1ではリザーブのソウルコアを置かない")
}

console.log("すべてのチェックに合格しました 🎉（part1481）")
